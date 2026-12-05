package com.sugamflow.school.student.service;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.security.BranchAccess;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.integration.ConfigEngineClient;
import com.sugamflow.school.student.persistence.entity.StudentAttachmentEntity;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.persistence.repo.StudentAttachmentRepository;
import com.sugamflow.school.student.persistence.repo.StudentRecordRepository;
import com.sugamflow.school.student.web.StudentException;
import java.time.Instant;
import java.util.Base64;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Student photo + KYC document vault. Distinct from issued certificates ({@code student_document}).
 * Uploads are JSON base64 (same pattern as existing document storage — no MultipartFile stack).
 */
@Service
public class StudentAttachmentService {

  private static final Logger log = LoggerFactory.getLogger(StudentAttachmentService.class);

  public static final String TYPE_STUDENT_PHOTO = "STUDENT_PHOTO";
  public static final String TYPE_FATHER_PHOTO = "FATHER_PHOTO";
  public static final String TYPE_MOTHER_PHOTO = "MOTHER_PHOTO";
  public static final String TYPE_GUARDIAN_PHOTO = "GUARDIAN_PHOTO";

  private static final Set<String> PHOTO_TYPES =
      Set.of(TYPE_STUDENT_PHOTO, TYPE_FATHER_PHOTO, TYPE_MOTHER_PHOTO, TYPE_GUARDIAN_PHOTO);

  private static final Set<String> DOCUMENT_TYPES =
      Set.of(
          "BIRTH_CERTIFICATE",
          "TRANSFER_CERTIFICATE",
          "PREVIOUS_MARKSHEET",
          "AADHAAR_COPY",
          "INCOME_CERTIFICATE",
          "CASTE_CERTIFICATE",
          "MEDICAL_CERTIFICATE",
          "PASSPORT_PHOTO",
          "OTHER");

  static final int MAX_SIGNED_URLS_PER_REQUEST = 500;

  private final StudentAttachmentRepository attachments;
  private final StudentRecordRepository students;
  private final ConfigEngineClient engines;
  private final AttachmentUrlSigner urlSigner;
  private final StudentVaultAccess vaultAccess;

  public StudentAttachmentService(
      StudentAttachmentRepository attachments,
      StudentRecordRepository students,
      ConfigEngineClient engines,
      AttachmentUrlSigner urlSigner,
      StudentVaultAccess vaultAccess) {
    this.attachments = attachments;
    this.students = students;
    this.engines = engines;
    this.urlSigner = urlSigner;
    this.vaultAccess = vaultAccess;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listForStudent(UUID studentId) {
    TenantScope scope = TenantContext.require();
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    requireBranch(scope, student);
    AccessScope access = vaultAccess.resolve(scope);
    if (!vaultAccess.allows(access, student, true)) {
      throw new StudentException("NOT_FOUND", "Student not found");
    }
    boolean photosOnly = !vaultAccess.allows(access, student, false);
    return attachments
        .findByOrganizationIdAndStudentIdOrderByCreatedAtDesc(scope.organizationId(), studentId)
        .stream()
        .filter(a -> !photosOnly || PHOTO_TYPES.contains(a.getAttachmentType()))
        .map(this::toDto)
        .toList();
  }

  @Transactional
  public Map<String, Object> upload(UUID studentId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    requireStaffWrite(scope);
    StudentRecordEntity student = requireStudent(studentId, scope.organizationId());
    requireBranch(scope, student);
    if (student.isDeleted()) {
      throw new StudentException("VALIDATION", "Restore student before uploading attachments");
    }

    Map<String, Object> settings = moduleSettings(scope);
    String type = normalizeType(String.valueOf(body.getOrDefault("type", "")));
    boolean photo = PHOTO_TYPES.contains(type);
    if (photo && !bool(settings.get("enableStudentPhoto"), true) && TYPE_STUDENT_PHOTO.equals(type)) {
      throw new StudentException("FEATURE_OFF", "Student photo upload is disabled in module settings");
    }
    if (photo
        && !TYPE_STUDENT_PHOTO.equals(type)
        && !bool(settings.get("enableGuardianPhoto"), true)) {
      throw new StudentException("FEATURE_OFF", "Guardian photo upload is disabled in module settings");
    }
    if (!photo && !bool(settings.get("enableDocumentVault"), true)) {
      throw new StudentException("FEATURE_OFF", "Document vault is disabled in module settings");
    }

    String contentType = String.valueOf(body.getOrDefault("contentType", "application/octet-stream"))
        .trim()
        .toLowerCase(Locale.ROOT);
    String fileName = String.valueOf(body.getOrDefault("fileName", type.toLowerCase(Locale.ROOT)))
        .trim();
    String b64 = String.valueOf(body.getOrDefault("contentBase64", "")).trim();
    if (b64.contains(",")) {
      // data URL prefix
      b64 = b64.substring(b64.indexOf(',') + 1);
    }
    if (b64.isBlank()) {
      throw new StudentException("VALIDATION", "contentBase64 is required");
    }
    byte[] bytes;
    try {
      bytes = Base64.getDecoder().decode(b64);
    } catch (IllegalArgumentException ex) {
      throw new StudentException("VALIDATION", "Invalid base64 content");
    }
    int maxKb =
        photo
            ? intOr(settings.get("maxPhotoKb"), 512)
            : intOr(settings.get("maxDocumentKb"), 2048);
    if (bytes.length > maxKb * 1024L) {
      throw new StudentException(
          "VALIDATION", "File exceeds maximum size of " + maxKb + " KB");
    }
    if (photo) {
      String detected = detectImageMime(bytes);
      if (detected == null) {
        throw new StudentException(
            "VALIDATION", "Photo must be a valid JPG, JPEG, PNG, or WEBP image");
      }
      contentType = detected;
      // Replace previous photo of same type (single active photo)
      attachments.deleteByOrganizationIdAndStudentIdAndAttachmentType(
          scope.organizationId(), studentId, type);
    } else if (!DOCUMENT_TYPES.contains(type)) {
      throw new StudentException("VALIDATION", "Unsupported attachment type: " + type);
    }

    StudentAttachmentEntity entity = new StudentAttachmentEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId(scope.organizationId());
    entity.setBranchId(scope.branchId());
    entity.setAcademicSessionId(scope.academicSessionId());
    entity.setStudentId(studentId);
    entity.setAdmissionNo(student.getAdmissionNo());
    entity.setAttachmentType(type);
    entity.setFileName(fileName);
    entity.setContentType(contentType);
    entity.setContentBase64(b64);
    entity.setByteLength(bytes.length);
    entity.setCreatedBy(scope.userId());
    entity.setCreatedAt(Instant.now());
    entity.setMeta(new LinkedHashMap<>());
    StudentAttachmentEntity saved = attachments.save(entity);

    if (TYPE_STUDENT_PHOTO.equals(type)) {
      Map<String, Object> answers =
          student.getAnswers() != null
              ? new LinkedHashMap<>(student.getAnswers())
              : new LinkedHashMap<>();
      answers.put("photoUrl", "/api/student/attachments/" + saved.getId() + "/content");
      answers.put("studentPhoto", saved.getId().toString());
      Object rawPhoto = answers.get("photo");
      if (rawPhoto != null) {
        String raw = String.valueOf(rawPhoto).trim();
        if (raw.startsWith("data:") || "on-file".equals(raw)) {
          answers.remove("photo");
        }
      }
      student.setAnswers(answers);
      student.setUpdatedAt(Instant.now());
      students.save(student);
    }

    return toDto(saved);
  }

  @Transactional
  public void delete(UUID attachmentId) {
    TenantScope scope = TenantContext.require();
    requireStaffWrite(scope);
    StudentAttachmentEntity entity =
        attachments
            .findByIdAndOrganizationId(attachmentId, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Attachment not found"));
    StudentRecordEntity student = requireStudent(entity.getStudentId(), scope.organizationId());
    requireBranch(scope, student);
    attachments.delete(entity);
    if (TYPE_STUDENT_PHOTO.equals(entity.getAttachmentType())) {
      Map<String, Object> answers =
          student.getAnswers() != null
              ? new LinkedHashMap<>(student.getAnswers())
              : new LinkedHashMap<>();
      String photoUrl = String.valueOf(answers.getOrDefault("photoUrl", ""));
      if (photoUrl.contains(attachmentId.toString())) {
        answers.remove("photoUrl");
        answers.remove("studentPhoto");
        student.setAnswers(answers);
        student.setUpdatedAt(Instant.now());
        students.save(student);
      }
    }
  }

  @Transactional(readOnly = true)
  public byte[] contentBytes(UUID attachmentId) {
    TenantScope scope = TenantContext.require();
    StudentAttachmentEntity entity =
        attachments
            .findByIdAndOrganizationId(attachmentId, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Attachment not found"));
    StudentRecordEntity student = requireStudent(entity.getStudentId(), scope.organizationId());
    requireBranch(scope, student);
    requireReadable(scope, entity, student);
    return decodeContent(entity);
  }

  /**
   * Signed {@code <img src>} URLs for photo attachments the caller may already read. Ids that are
   * unknown, not photos, or outside the caller's campus are omitted rather than failing the batch.
   */
  @Transactional(readOnly = true)
  public Map<String, Object> signedPhotoUrls(Collection<?> rawIds) {
    TenantScope scope = TenantContext.require();
    AccessScope access = vaultAccess.resolve(scope);
    Set<UUID> ids = new LinkedHashSet<>();
    if (rawIds != null) {
      for (Object raw : rawIds) {
        if (ids.size() >= MAX_SIGNED_URLS_PER_REQUEST) {
          break;
        }
        UUID id = parseUuid(raw);
        if (id != null) {
          ids.add(id);
        }
      }
    }
    Map<String, String> urls = new LinkedHashMap<>();
    long expiresAt = 0;
    if (!ids.isEmpty()) {
      List<StudentAttachmentEntity> rows =
          attachments.findAllById(ids).stream()
              .filter(a -> scope.organizationId().equals(a.getOrganizationId()))
              .filter(a -> PHOTO_TYPES.contains(a.getAttachmentType()))
              .toList();
      Set<UUID> studentIds = new HashSet<>();
      rows.forEach(a -> studentIds.add(a.getStudentId()));
      Map<UUID, StudentRecordEntity> byId = new HashMap<>();
      students.findAllById(studentIds).stream()
          .filter(s -> scope.organizationId().equals(s.getOrganizationId()))
          .forEach(s -> byId.put(s.getId(), s));
      for (StudentAttachmentEntity a : rows) {
        StudentRecordEntity student = byId.get(a.getStudentId());
        if (student == null
            || !branchAllows(scope, student)
            || !vaultAccess.allows(access, student, true)) {
          continue;
        }
        AttachmentUrlSigner.SignedUrl signed = urlSigner.sign(a.getId(), scope.organizationId());
        urls.put(a.getId().toString(), signed.url());
        expiresAt = signed.expiresAtEpochSeconds();
      }
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("urls", urls);
    out.put("expiresAt", expiresAt);
    return out;
  }

  /** Photo served from a signed URL (no JWT / tenant context). Empty when the link is invalid. */
  @Transactional(readOnly = true)
  public Optional<SignedContent> signedPhotoContent(
      UUID attachmentId, String organizationId, long exp, String sig) {
    if (!urlSigner.verify(attachmentId, organizationId, exp, sig)) {
      return Optional.empty();
    }
    Optional<StudentAttachmentEntity> found =
        attachments
            .findByIdAndOrganizationId(attachmentId, organizationId.trim())
            .filter(a -> PHOTO_TYPES.contains(a.getAttachmentType()));
    if (found.isEmpty()) {
      return Optional.empty();
    }
    StudentAttachmentEntity entity = found.get();
    return Optional.of(
        new SignedContent(entity, decodeContent(entity), urlSigner.remainingSeconds(exp)));
  }

  public record SignedContent(
      StudentAttachmentEntity meta, byte[] bytes, long cacheSeconds) {}

  private byte[] decodeContent(StudentAttachmentEntity entity) {
    String stored = entity.getContentBase64();
    if (stored == null || stored.isBlank()) {
      log.warn(
          "Attachment content missing attachmentId={} studentId={} tenantId={} type={}",
          entity.getId(),
          entity.getStudentId(),
          entity.getOrganizationId(),
          entity.getAttachmentType());
      throw new StudentException("NOT_FOUND", "Attachment content is missing");
    }
    try {
      byte[] bytes = Base64.getDecoder().decode(stored);
      if (bytes.length == 0) {
        log.warn(
            "Attachment content empty attachmentId={} studentId={} tenantId={} type={}",
            entity.getId(),
            entity.getStudentId(),
            entity.getOrganizationId(),
            entity.getAttachmentType());
        throw new StudentException("NOT_FOUND", "Attachment content is missing");
      }
      return bytes;
    } catch (IllegalArgumentException ex) {
      log.warn(
          "Attachment content corrupt attachmentId={} studentId={} tenantId={} type={}",
          entity.getId(),
          entity.getStudentId(),
          entity.getOrganizationId(),
          entity.getAttachmentType());
      throw new StudentException("VALIDATION", "Corrupt attachment content");
    }
  }

  private static boolean branchAllows(TenantScope scope, StudentRecordEntity student) {
    try {
      BranchAccess.requireEntityBranch(scope, student.getBranchId());
      return true;
    } catch (SecurityException ex) {
      return false;
    }
  }

  private static UUID parseUuid(Object raw) {
    if (raw == null) {
      return null;
    }
    String value = String.valueOf(raw).trim();
    int marker = value.indexOf("/attachments/");
    if (marker >= 0) {
      value = value.substring(marker + "/attachments/".length());
      int slash = value.indexOf('/');
      if (slash >= 0) {
        value = value.substring(0, slash);
      }
    }
    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException ex) {
      return null;
    }
  }

  @Transactional(readOnly = true)
  public StudentAttachmentEntity require(UUID attachmentId) {
    TenantScope scope = TenantContext.require();
    StudentAttachmentEntity entity =
        attachments
            .findByIdAndOrganizationId(attachmentId, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Attachment not found"));
    requireReadable(
        scope, entity, requireStudent(entity.getStudentId(), scope.organizationId()));
    return entity;
  }

  private void requireReadable(
      TenantScope scope, StudentAttachmentEntity entity, StudentRecordEntity student) {
    boolean photo = PHOTO_TYPES.contains(entity.getAttachmentType());
    if (!vaultAccess.allows(vaultAccess.resolve(scope), student, photo)) {
      throw new StudentException("NOT_FOUND", "Attachment not found");
    }
  }

  private Map<String, Object> toDto(StudentAttachmentEntity e) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("id", e.getId().toString());
    out.put("studentId", e.getStudentId().toString());
    out.put("admissionNo", e.getAdmissionNo());
    out.put("attachmentType", e.getAttachmentType());
    out.put("fileName", e.getFileName());
    out.put("contentType", e.getContentType());
    out.put("byteLength", e.getByteLength());
    out.put("createdBy", e.getCreatedBy());
    out.put("createdAt", e.getCreatedAt() != null ? e.getCreatedAt().toString() : null);
    out.put("contentUrl", "/api/student/attachments/" + e.getId() + "/content");
    boolean photo = PHOTO_TYPES.contains(e.getAttachmentType());
    out.put("photo", photo);
    if (photo && e.getOrganizationId() != null) {
      out.put("signedContentUrl", urlSigner.sign(e.getId(), e.getOrganizationId()).url());
    }
    return out;
  }

  private String normalizeType(String raw) {
    String t = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
    if (PHOTO_TYPES.contains(t) || DOCUMENT_TYPES.contains(t)) {
      return t;
    }
    throw new StudentException(
        "VALIDATION",
        "Supported types: STUDENT_PHOTO, FATHER_PHOTO, MOTHER_PHOTO, GUARDIAN_PHOTO, "
            + "BIRTH_CERTIFICATE, TRANSFER_CERTIFICATE, PREVIOUS_MARKSHEET, AADHAAR_COPY, "
            + "INCOME_CERTIFICATE, CASTE_CERTIFICATE, MEDICAL_CERTIFICATE, PASSPORT_PHOTO, OTHER");
  }

  private static String detectImageMime(byte[] bytes) {
    if (bytes.length >= 3
        && (bytes[0] & 0xFF) == 0xFF
        && (bytes[1] & 0xFF) == 0xD8
        && (bytes[2] & 0xFF) == 0xFF) {
      return "image/jpeg";
    }
    if (bytes.length >= 8
        && (bytes[0] & 0xFF) == 0x89
        && bytes[1] == 0x50
        && bytes[2] == 0x4E
        && bytes[3] == 0x47) {
      return "image/png";
    }
    if (bytes.length >= 12
        && bytes[0] == 'R'
        && bytes[1] == 'I'
        && bytes[2] == 'F'
        && bytes[3] == 'F'
        && bytes[8] == 'W'
        && bytes[9] == 'E'
        && bytes[10] == 'B'
        && bytes[11] == 'P') {
      return "image/webp";
    }
    return null;
  }

  private StudentRecordEntity requireStudent(UUID id, String org) {
    return students
        .findByIdAndOrganizationId(id, org)
        .orElseThrow(() -> new StudentException("NOT_FOUND", "Student not found"));
  }

  private void requireBranch(TenantScope scope, StudentRecordEntity student) {
    try {
      BranchAccess.requireEntityBranch(scope, student.getBranchId());
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
  }

  private void requireStaffWrite(TenantScope scope) {
    try {
      PersonaRoles.requireStaffWrite(scope);
    } catch (SecurityException ex) {
      throw new StudentException("FORBIDDEN", ex.getMessage());
    }
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> moduleSettings(TenantScope scope) {
    Map<String, Object> module = engines.getModuleSettings(scope, "student");
    Object settings = module != null ? module.get("settings") : null;
    if (settings instanceof Map<?, ?> m) {
      return new LinkedHashMap<>((Map<String, Object>) m);
    }
    return Map.of();
  }

  private static boolean bool(Object v, boolean def) {
    if (v == null) return def;
    if (v instanceof Boolean b) return b;
    return Boolean.parseBoolean(String.valueOf(v));
  }

  private static int intOr(Object v, int def) {
    if (v == null) return def;
    if (v instanceof Number n) return n.intValue();
    try {
      return Integer.parseInt(String.valueOf(v));
    } catch (NumberFormatException ex) {
      return def;
    }
  }
}
