package com.sugamflow.school.formbuilder.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.formbuilder.persistence.entity.FormDefinitionEntity;
import com.sugamflow.school.formbuilder.persistence.repo.FormDefinitionRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;

class FormDefinitionSeedRunnerTest {

  @Test
  void startupSeedsStudentMasterAndAdmissionForm() {
    List<FormDefinitionEntity> saved = new ArrayList<>();
    FormDefinitionRepository repo = mock(FormDefinitionRepository.class);
    when(repo.findByOrganizationIdIsNullAndFormKey(anyString())).thenReturn(Optional.empty());
    when(repo.save(any(FormDefinitionEntity.class)))
        .thenAnswer(
            inv -> {
              FormDefinitionEntity row = inv.getArgument(0);
              saved.add(row);
              return row;
            });

    new FormDefinitionSeedRunner(new FormDefinitionService(repo))
        .run(new DefaultApplicationArguments());

    List<String> keys = saved.stream().map(FormDefinitionEntity::getFormKey).toList();
    assertTrue(keys.contains("student_master"));
    assertTrue(keys.contains("admission_form"));
  }

  @Test
  void aSeedFailureDoesNotStopTheServiceFromStarting() {
    FormDefinitionService forms = mock(FormDefinitionService.class);
    doThrow(new IllegalStateException("db down")).when(forms).ensureDefaults();

    assertDoesNotThrow(() -> new FormDefinitionSeedRunner(forms).run(new DefaultApplicationArguments()));
    verify(forms, times(1)).ensureDefaults();
  }
}
