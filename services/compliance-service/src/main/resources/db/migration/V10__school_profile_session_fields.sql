-- SS-1: School Profile identity / contact / session month fields (additive).
ALTER TABLE school_compliance_profile
    ADD COLUMN IF NOT EXISTS school_tagline VARCHAR(255),
    ADD COLUMN IF NOT EXISTS header_tagline TEXT,
    ADD COLUMN IF NOT EXISTS short_sms_name VARCHAR(20),
    ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(30),
    ADD COLUMN IF NOT EXISTS website_url VARCHAR(255),
    ADD COLUMN IF NOT EXISTS session_start_month INT NOT NULL DEFAULT 4,
    ADD COLUMN IF NOT EXISTS school_months JSONB NOT NULL DEFAULT '[4,5,6,7,8,9,10,11,12,1,2,3]'::jsonb,
    ADD COLUMN IF NOT EXISTS session_start_date DATE,
    ADD COLUMN IF NOT EXISTS session_end_date DATE;

ALTER TABLE school_compliance_profile
    DROP CONSTRAINT IF EXISTS chk_session_start_month;
ALTER TABLE school_compliance_profile
    ADD CONSTRAINT chk_session_start_month
    CHECK (session_start_month BETWEEN 1 AND 12);
