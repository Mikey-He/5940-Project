// Registered documents in the database (C7, U2): one row per kind, replaced on registration
// (BR-REG-5, FR-1.8). The file is read by src/files.ts before the write, never inside it (1.1).
import type { DocumentKind } from "../types.js";
import {
  deleteBy,
  getBy,
  insert,
  withRead,
  withWrite,
  type Db,
} from "../db.js";
import { newId, toTimestamp, type Row } from "../core/schema.js";

export function getDocumentRow(
  db: Db,
  kind: DocumentKind,
): Row<"documents"> | undefined {
  return withRead(db, () => getBy(db, "documents", "kind", kind));
}

/** Stores a read document, replacing any earlier document of that kind. */
export function putDocument(
  db: Db,
  doc: {
    kind: DocumentKind;
    path: string;
    fileName: string;
    size: number;
    sha256: string;
  },
  now: Date,
): Row<"documents"> {
  const row: Row<"documents"> = {
    kind: doc.kind,
    id: newId("document"),
    path: doc.path,
    file_name: doc.fileName,
    size_bytes: doc.size,
    sha256: doc.sha256,
    registered_at: toTimestamp(now),
  };
  withWrite(db, () => {
    deleteBy(db, "documents", "kind", doc.kind);
    insert(db, "documents", row);
  });
  return row;
}
