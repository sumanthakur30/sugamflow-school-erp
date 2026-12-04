package com.sugamflow.school.formbuilder.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.sugamflow.school.formbuilder.persistence.entity.FormDefinitionEntity;
import com.sugamflow.school.formbuilder.persistence.repo.FormDefinitionRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class FormDefinitionServiceDefaultsTest {

  @Test
  void schoolDefaultsDoNotSeedHospitalIpdForms() {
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

    new FormDefinitionService(repo).ensureDefaults();

    List<String> keys = saved.stream().map(FormDefinitionEntity::getFormKey).toList();
    assertTrue(keys.contains("student_master"));
    assertTrue(keys.contains("admission_form"));
    assertTrue(keys.stream().noneMatch(k -> k.startsWith("ipd_")));
    assertFalse(keys.isEmpty());
  }
}
