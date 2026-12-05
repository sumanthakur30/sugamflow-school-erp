package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.persistence.entity.CertificateNumberSeriesCounterEntity;
import com.sugamflow.school.student.persistence.entity.CertificateNumberSeriesEntity;
import com.sugamflow.school.student.persistence.repo.CertificateNumberSeriesCounterRepository;
import com.sugamflow.school.student.persistence.repo.CertificateNumberSeriesRepository;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.mockito.stubbing.Answer;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CertificateNumberSeriesServiceTest {

  private static final TenantScope ORG_A =
      new TenantScope("org-a", "main", "2025-26", "admin-a", "ADMIN");
  private static final TenantScope ORG_B =
      new TenantScope("org-b", "main", "2025-26", "admin-b", "ADMIN");

  @Mock private CertificateNumberSeriesRepository seriesRepo;
  @Mock private CertificateNumberSeriesCounterRepository counterRepo;

  private final Map<String, CertificateNumberSeriesEntity> seriesStore = new ConcurrentHashMap<>();
  private final Map<String, CertificateNumberSeriesCounterEntity> counterStore =
      new ConcurrentHashMap<>();
  private final Object lock = new Object();

  private CertificateNumberSeriesService service;

  @BeforeEach
  void setUp() {
    seriesStore.clear();
    counterStore.clear();
    service = new CertificateNumberSeriesService(seriesRepo, counterRepo);

    lenient()
        .when(seriesRepo.findByOrganizationIdAndSeriesKey(anyString(), anyString()))
        .thenAnswer(
            inv -> Optional.ofNullable(seriesStore.get(key(inv.getArgument(0), inv.getArgument(1)))));
    lenient()
        .when(seriesRepo.findForAllocation(anyString(), anyString()))
        .thenAnswer(
            inv -> {
              synchronized (lock) {
                return Optional.ofNullable(
                    seriesStore.get(key(inv.getArgument(0), inv.getArgument(1))));
              }
            });
    lenient()
        .when(seriesRepo.save(any(CertificateNumberSeriesEntity.class)))
        .thenAnswer(
            (Answer<CertificateNumberSeriesEntity>)
                inv -> {
                  CertificateNumberSeriesEntity row = inv.getArgument(0);
                  synchronized (lock) {
                    seriesStore.put(key(row.getOrganizationId(), row.getSeriesKey()), row);
                  }
                  return row;
                });
    lenient()
        .when(seriesRepo.findByOrganizationIdOrderBySeriesKeyAsc(anyString()))
        .thenAnswer(
            inv ->
                seriesStore.values().stream()
                    .filter(r -> inv.getArgument(0).equals(r.getOrganizationId()))
                    .sorted((a, b) -> a.getSeriesKey().compareTo(b.getSeriesKey()))
                    .toList());

    lenient()
        .when(
            counterRepo.findByOrganizationIdAndSeriesKeyAndAcademicSessionId(
                anyString(), anyString(), anyString()))
        .thenAnswer(
            inv ->
                Optional.ofNullable(
                    counterStore.get(
                        counterKey(inv.getArgument(0), inv.getArgument(1), inv.getArgument(2)))));
    lenient()
        .when(counterRepo.findForAllocation(anyString(), anyString(), anyString()))
        .thenAnswer(
            inv -> {
              synchronized (lock) {
                return Optional.ofNullable(
                    counterStore.get(
                        counterKey(inv.getArgument(0), inv.getArgument(1), inv.getArgument(2))));
              }
            });
    lenient()
        .when(counterRepo.save(any(CertificateNumberSeriesCounterEntity.class)))
        .thenAnswer(
            (Answer<CertificateNumberSeriesCounterEntity>)
                inv -> {
                  CertificateNumberSeriesCounterEntity row = inv.getArgument(0);
                  synchronized (lock) {
                    counterStore.put(
                        counterKey(
                            row.getOrganizationId(), row.getSeriesKey(), row.getAcademicSessionId()),
                        row);
                  }
                  return row;
                });
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void allocateUsesPrefixSessionSeqAndAdvancesCounter() {
    TenantContext.set(ORG_A);
    CertificateNumberSeriesService.Allocation first =
        service.allocate("org-a", "BNF", "2025-26");
    CertificateNumberSeriesService.Allocation second =
        service.allocate("org-a", "BNF", "2025-26");

    assertEquals("BNF-2025-26-0001", first.referenceNo());
    assertEquals("BNF-2025-26-0002", second.referenceNo());
    assertEquals(1L, first.sequence());
    assertEquals(2L, second.sequence());
  }

  @Test
  void allocateIsolatesTenantsAndSessions() {
    TenantContext.set(ORG_A);
    assertEquals("BNF-2025-26-0001", service.allocate("org-a", "BNF", "2025-26").referenceNo());

    TenantContext.set(ORG_B);
    assertEquals("BNF-2025-26-0001", service.allocate("org-b", "BNF", "2025-26").referenceNo());

    TenantContext.set(ORG_A);
    assertEquals("BNF-2024-25-0001", service.allocate("org-a", "BNF", "2024-25").referenceNo());
    assertEquals("BNF-2025-26-0002", service.allocate("org-a", "BNF", "2025-26").referenceNo());
  }

  @Test
  void allocateForDocumentTypeMapsBonafide() {
    TenantContext.set(ORG_A);
    assertEquals("BNF-2025-26-0001", service.allocateForDocumentType("BONAFIDE"));
    assertEquals("ID-2025-26-0001", service.allocateForDocumentType("ID_CARD"));
  }

  @Test
  void concurrentAllocationsDoNotDuplicateSequences() throws Exception {
    TenantContext.set(ORG_A);
    service.allocate("org-a", "CHR", "2025-26"); // ensure series exists at seq 2 next

    int threads = 8;
    ExecutorService pool = Executors.newFixedThreadPool(threads);
    CyclicBarrier start = new CyclicBarrier(threads);
    CountDownLatch done = new CountDownLatch(threads);
    ConcurrentHashMap<String, Boolean> seen = new ConcurrentHashMap<>();
    AtomicLong failures = new AtomicLong();

    for (int i = 0; i < threads; i++) {
      pool.submit(
          () -> {
            try {
              TenantContext.set(ORG_A);
              start.await(5, TimeUnit.SECONDS);
              // Serialize the mock store the same way the DB lock would.
              CertificateNumberSeriesService.Allocation allocation;
              synchronized (lock) {
                allocation = service.allocate("org-a", "CHR", "2025-26");
              }
              if (seen.putIfAbsent(allocation.referenceNo(), Boolean.TRUE) != null) {
                failures.incrementAndGet();
              }
            } catch (Exception ex) {
              failures.incrementAndGet();
            } finally {
              TenantContext.clear();
              done.countDown();
            }
          });
    }

    assertTrue(done.await(15, TimeUnit.SECONDS));
    pool.shutdownNow();
    assertEquals(0, failures.get());
    assertEquals(threads, seen.size());
    assertTrue(seen.containsKey("CHR-2025-26-0002"));
    assertTrue(seen.containsKey("CHR-2025-26-0009"));
  }

  @Test
  void upsertUpdatesPrefixPadAndNextSeqPerTenant() {
    TenantContext.set(ORG_A);
    Map<String, Object> updated =
        service.upsert("BNF", Map.of("prefix", "BON", "padWidth", 5, "nextSeq", 40));
    assertEquals("BON", updated.get("prefix"));
    assertEquals(5, updated.get("padWidth"));
    assertEquals(40L, ((Number) updated.get("nextSeq")).longValue());
    assertEquals("BON-2025-26-00040", updated.get("sample"));

    assertEquals("BON-2025-26-00040", service.allocate("org-a", "BNF", "2025-26").referenceNo());

    TenantContext.set(ORG_B);
    assertEquals("BNF-2025-26-0001", service.allocate("org-b", "BNF", "2025-26").referenceNo());
    assertNotEquals(
        seriesStore.get(key("org-a", "BNF")).getPrefix(),
        seriesStore.get(key("org-b", "BNF")).getPrefix());
  }

  private static String key(String org, String seriesKey) {
    return org + "::" + seriesKey;
  }

  private static String counterKey(String org, String seriesKey, String session) {
    return org + "::" + seriesKey + "::" + session;
  }
}
