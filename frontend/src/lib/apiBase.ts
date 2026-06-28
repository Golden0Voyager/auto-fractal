/** Shared API base URL — single source of truth across the frontend. */
export const API_BASE: string =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
