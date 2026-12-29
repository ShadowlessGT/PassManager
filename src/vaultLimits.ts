/** Base64 ciphertext limit shared by chunked cloud and encrypted file import. */
export const CLOUD_PART_SIZE=300_000;
export const CLOUD_MAX_PARTS=256;
export const MAX_VAULT_CIPHERTEXT=CLOUD_PART_SIZE*CLOUD_MAX_PARTS;
