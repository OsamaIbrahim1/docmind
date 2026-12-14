-- Vectors from different embedding models cannot be compared, so remember which model indexed each document.
ALTER TABLE documents ADD COLUMN embedding_model text;
