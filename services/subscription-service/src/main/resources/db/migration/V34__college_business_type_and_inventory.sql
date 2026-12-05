-- Slice 7: additive COLLEGE business type + college-mode feature flags.
-- Does not alter SCHOOL or Shop retail catalog rows.

INSERT INTO business_type (code, name, description, sort_order) VALUES
    ('COLLEGE', 'College / Higher Education', 'UG/PG campus ERP sharing School infrastructure', 15)
ON CONFLICT (code) DO NOTHING;

INSERT INTO module_definition (code, business_type_code, name, description, sort_order) VALUES
    ('SCHOOL_INVENTORY', 'SCHOOL', 'Inventory & Assets', 'Campus inventory and asset tracking', 135),
    ('COLLEGE_CORE', 'COLLEGE', 'College Core', 'Shared admin, branding, forms, workflows', 10),
    ('COLLEGE_ACADEMIC', 'COLLEGE', 'Higher-Ed Academic', 'Departments, programs, CBCS courses, semesters', 20),
    ('COLLEGE_STUDENT', 'COLLEGE', 'Student Master', 'Student records with PRN / registration', 30),
    ('COLLEGE_EXAM', 'COLLEGE', 'Examinations', 'Internal + end-sem, SGPA/CGPA, backlogs', 40),
    ('COLLEGE_PLACEMENT', 'COLLEGE', 'Training & Placement', 'Campus drives and offer tracking', 50)
ON CONFLICT (code) DO NOTHING;

INSERT INTO feature_definition (code, module_code, name, sort_order) VALUES
    ('FEATURE_COLLEGE_MODE', 'COLLEGE_ACADEMIC', 'College / Higher-Ed mode', 10),
    ('FEATURE_CBCS', 'COLLEGE_ACADEMIC', 'CBCS course registration', 20),
    ('FEATURE_SGPA_CGPA', 'COLLEGE_EXAM', 'SGPA / CGPA transcripts', 10),
    ('FEATURE_BACKLOGS', 'COLLEGE_EXAM', 'Backlogs / ATKT tracking', 20),
    ('FEATURE_FACULTY_WORKLOAD', 'COLLEGE_ACADEMIC', 'Faculty L-T-P workload', 30),
    ('FEATURE_PLACEMENT', 'COLLEGE_PLACEMENT', 'Training & Placement drives', 10)
ON CONFLICT (code) DO NOTHING;
