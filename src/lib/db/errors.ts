/** Shared by the Firestore and Supabase backends so callers can keep checking `err.status` (409 = already exists, 404 = missing). */
export class FirestoreError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "FirestoreError";
  }
}
