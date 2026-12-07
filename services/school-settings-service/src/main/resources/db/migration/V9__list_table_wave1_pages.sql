-- Phase 6: Wave-1 list pages — Student Directory, Staff Directory, Leads.

INSERT INTO list_page_registry (
    page_key, module_key, route_path, title, feature_flag,
    default_sort_by, default_sort_dir, default_page_size, supports_export, payload
) VALUES
(
    'students.directory',
    'students',
    '/admin/student-directory',
    'Student Directory',
    'FEATURE_STUDENT_MASTER',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true,"default":""},{"key":"classSection","visible":true},{"key":"gender","visible":true},{"key":"transport","visible":true},{"key":"hostel","visible":true}],"actions":[{"key":"open"},{"key":"edit"},{"key":"export"}]}'::jsonb
),
(
    'staff.directory',
    'staff',
    '/admin/staff-directory',
    'Staff Directory',
    'FEATURE_STAFF_MASTER',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true,"default":""},{"key":"department","visible":true},{"key":"designation","visible":true},{"key":"employmentType","visible":true}],"actions":[{"key":"open"},{"key":"edit"},{"key":"invite"},{"key":"export"}]}'::jsonb
),
(
    'admission.leads',
    'admission',
    '/admin/leads',
    'Leads/Inquiry',
    'FEATURE_ADMISSION',
    'updatedAt',
    'DESC',
    20,
    TRUE,
    '{"filters":[{"key":"status","visible":true,"default":""},{"key":"classAppliedFor","visible":true},{"key":"assignedTo","visible":true},{"key":"scheduledAt","visible":true}],"actions":[{"key":"edit"},{"key":"convert"},{"key":"export"}]}'::jsonb
);

INSERT INTO list_column_registry (
    page_key, column_key, label_default, data_type, sortable, filterable, sensitive,
    source, form_field_key, default_visible, default_sequence, mandatory, payload
) VALUES
    -- Student Directory
    ('students.directory', 'admissionNo',        'Admission No',     'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  10, FALSE, '{}'::jsonb),
    ('students.directory', 'fullName',           'Student Name',     'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  20, TRUE,  '{}'::jsonb),
    ('students.directory', 'photoUrl',           'Photo',            'TEXT',   FALSE, FALSE, FALSE, 'ENTITY', NULL, TRUE,  25, FALSE, '{}'::jsonb),
    ('students.directory', 'classSection',       'Class / Section',  'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  30, FALSE, '{}'::jsonb),
    ('students.directory', 'gender',             'Gender',           'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  40, FALSE, '{}'::jsonb),
    ('students.directory', 'status',             'Status',           'STATUS', TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  50, TRUE,  '{"kind":"status"}'::jsonb),
    ('students.directory', 'mobile',             'Mobile',           'TEXT',   FALSE, TRUE,  TRUE,  'ENTITY', NULL, TRUE,  60, FALSE, '{}'::jsonb),
    ('students.directory', 'penNumber',          'PEN',              'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  70, FALSE, '{}'::jsonb),
    ('students.directory', 'apaarId',            'APAAR',            'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  80, FALSE, '{}'::jsonb),
    ('students.directory', 'samagraId',          'Samagra',          'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, FALSE, 90, FALSE, '{}'::jsonb),
    ('students.directory', 'schoolStudentId',    'School Student ID','TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, FALSE,100, FALSE, '{}'::jsonb),
    ('students.directory', 'branchId',           'Branch',           'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE, 110, FALSE, '{}'::jsonb),
    ('students.directory', 'academicSessionId',  'Session',          'TEXT',   FALSE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 120, FALSE, '{}'::jsonb),
    ('students.directory', 'category',           'Category',         'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, FALSE,130, FALSE, '{}'::jsonb),
    ('students.directory', 'house',              'House',            'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, FALSE,140, FALSE, '{}'::jsonb),
    ('students.directory', 'parentName',         'Parent',           'TEXT',   FALSE, TRUE,  FALSE, 'ENTITY', NULL, FALSE,150, FALSE, '{}'::jsonb),
    ('students.directory', 'transport',          'Transport',        'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, FALSE,160, FALSE, '{}'::jsonb),
    ('students.directory', 'hostel',             'Hostel',           'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, FALSE,170, FALSE, '{}'::jsonb),
    ('students.directory', 'updatedAt',          'Updated',          'DATE',   TRUE,  FALSE, FALSE, 'ENTITY', NULL, FALSE,180, FALSE, '{"kind":"updatedAt"}'::jsonb),

    -- Staff Directory
    ('staff.directory', 'employeeNo',     'Employee No',     'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  10, FALSE, '{}'::jsonb),
    ('staff.directory', 'fullName',       'Staff Name',      'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  20, TRUE,  '{}'::jsonb),
    ('staff.directory', 'department',     'Department',      'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  30, FALSE, '{}'::jsonb),
    ('staff.directory', 'designation',    'Designation',     'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  40, FALSE, '{}'::jsonb),
    ('staff.directory', 'employmentType', 'Employment Type', 'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  50, FALSE, '{}'::jsonb),
    ('staff.directory', 'gender',         'Gender',          'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, FALSE, 60, FALSE, '{}'::jsonb),
    ('staff.directory', 'status',         'Status',          'STATUS', TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  70, TRUE,  '{"kind":"status"}'::jsonb),
    ('staff.directory', 'mobile',         'Mobile',          'TEXT',   FALSE, TRUE,  TRUE,  'ENTITY', NULL, TRUE,  80, FALSE, '{}'::jsonb),
    ('staff.directory', 'email',          'Email',           'TEXT',   FALSE, TRUE,  TRUE,  'ENTITY', NULL, FALSE, 90, FALSE, '{}'::jsonb),
    ('staff.directory', 'branchId',       'Branch',          'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE, 100, FALSE, '{}'::jsonb),
    ('staff.directory', 'joiningDate',    'Joining Date',    'DATE',   TRUE,  FALSE, FALSE, 'ENTITY', NULL, FALSE,110, FALSE, '{}'::jsonb),
    ('staff.directory', 'updatedAt',      'Updated',         'DATE',   TRUE,  FALSE, FALSE, 'ENTITY', NULL, FALSE,120, FALSE, '{"kind":"updatedAt"}'::jsonb),

    -- Leads / Inquiry
    ('admission.leads', 'student',         'Student',      'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  10, TRUE,  '{"kind":"student"}'::jsonb),
    ('admission.leads', 'contact',         'Contact',      'TEXT',   FALSE, TRUE,  TRUE,  'ENTITY', NULL, TRUE,  20, FALSE, '{"kind":"contact"}'::jsonb),
    ('admission.leads', 'address',         'Address',      'TEXT',   FALSE, FALSE, FALSE, 'ENTITY', NULL, TRUE,  30, FALSE, '{}'::jsonb),
    ('admission.leads', 'classAppliedFor', 'Applied For',  'TEXT',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  40, FALSE, '{}'::jsonb),
    ('admission.leads', 'createdBy',       'Created By',   'TEXT',   FALSE, FALSE, FALSE, 'ENTITY', NULL, TRUE,  50, FALSE, '{"kind":"createdBy"}'::jsonb),
    ('admission.leads', 'scheduledAt',     'Scheduled At', 'DATE',   TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  60, FALSE, '{}'::jsonb),
    ('admission.leads', 'status',          'Status',       'STATUS', TRUE,  TRUE,  FALSE, 'ENTITY', NULL, TRUE,  70, TRUE,  '{"kind":"status"}'::jsonb),
    ('admission.leads', 'remark',          'Remark',       'TEXT',   FALSE, FALSE, FALSE, 'ENTITY', NULL, TRUE,  80, FALSE, '{}'::jsonb);
