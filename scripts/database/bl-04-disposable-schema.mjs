/**
 * Dedicated disposable schema bundle for BL-04 integrated acceptance.
 *
 * BL-04 introduces no migration of its own; it reuses the complete accepted
 * disposable schema through BL-03 (including storefront, recruitment,
 * notification and AI infrastructure objects).
 */
import { BL_03_SCHEMA_FILES } from "./bl-03-disposable-schema.mjs";

export const BL_04_SCHEMA_FILES = [...BL_03_SCHEMA_FILES];
