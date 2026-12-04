package com.sugamflow.school.student.web;

import com.sugamflow.school.student.service.StudentAttachmentService;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Photo bytes for HMAC-signed URLs issued by {@code POST /api/student/attachments/signed-urls}. The
 * gateway passes {@code /api/student/public/**} without a JWT; the signature is the credential.
 */
@RestController
@RequestMapping("/api/student/public/attachments")
public class PublicStudentAttachmentController {

  private final StudentAttachmentService service;

  public PublicStudentAttachmentController(StudentAttachmentService service) {
    this.service = service;
  }

  @GetMapping("/{attachmentId}/content")
  public ResponseEntity<byte[]> content(
      @PathVariable("attachmentId") String attachmentId,
      @RequestParam(value = "org", required = false) String org,
      @RequestParam(value = "exp", required = false) Long exp,
      @RequestParam(value = "sig", required = false) String sig) {
    UUID id;
    try {
      id = UUID.fromString(attachmentId);
    } catch (IllegalArgumentException ex) {
      return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
    }
    if (org == null || exp == null || sig == null) {
      return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
    }
    return service
        .signedPhotoContent(id, org, exp, sig)
        .map(
            content -> {
              String type = content.meta().getContentType();
              MediaType media =
                  type != null && type.startsWith("image/")
                      ? MediaType.parseMediaType(type)
                      : MediaType.APPLICATION_OCTET_STREAM;
              return ResponseEntity.ok()
                  .cacheControl(
                      CacheControl.maxAge(Duration.ofSeconds(content.cacheSeconds()))
                          .cachePrivate())
                  .header("X-Content-Type-Options", "nosniff")
                  .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                  .contentType(media)
                  .body(content.bytes());
            })
        .orElseGet(() -> ResponseEntity.status(HttpStatus.FORBIDDEN).build());
  }
}
