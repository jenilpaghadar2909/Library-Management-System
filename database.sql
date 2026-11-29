CREATE TABLE IF NOT EXISTS books (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  author VARCHAR(150) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'General',
  isbn VARCHAR(30) UNIQUE,
  total_copies INTEGER NOT NULL DEFAULT 1 CHECK (total_copies >= 0),
  available_copies INTEGER NOT NULL DEFAULT 1 CHECK (available_copies >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (available_copies <= total_copies)
);

CREATE TABLE IF NOT EXISTS members (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(200) NOT NULL UNIQUE,
  phone VARCHAR(30),
  joined_at DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS issue_records (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  book_id BIGINT NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  member_id BIGINT NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  return_date DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'Issued' CHECK (status IN ('Issued','Returned')),
  CHECK (due_date >= issue_date),
  CHECK ((status = 'Issued' AND return_date IS NULL) OR (status = 'Returned' AND return_date IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS fines (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  issue_id BIGINT NOT NULL UNIQUE REFERENCES issue_records(id) ON DELETE CASCADE,
  days_late INTEGER NOT NULL DEFAULT 0 CHECK (days_late >= 0),
  amount NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  paid BOOLEAN NOT NULL DEFAULT FALSE,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_issue_records_member ON issue_records(member_id);
CREATE INDEX IF NOT EXISTS idx_issue_records_book ON issue_records(book_id);
CREATE INDEX IF NOT EXISTS idx_issue_records_status ON issue_records(status);

-- Optional sample data (run once if you want sample records)
INSERT INTO books (title, author, category, isbn, total_copies, available_copies)
VALUES
('The Alchemist', 'Paulo Coelho', 'Fiction', '9780061122415', 4, 4),
('Clean Code', 'Robert C. Martin', 'Programming', '9780132350884', 3, 3)
ON CONFLICT (isbn) DO NOTHING;
