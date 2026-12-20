CREATE TABLE IF NOT EXISTS products (
  product_id VARCHAR(100) PRIMARY KEY,
  category VARCHAR(100) NOT NULL,
  name VARCHAR(100) NOT NULL,
  price DECIMAL(10, 2) NULL,
  payload JSON NOT NULL,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT products_price_check CHECK (price IS NULL OR price >= 0),
  INDEX products_category_idx (category),
  INDEX products_position_idx (position)
);
