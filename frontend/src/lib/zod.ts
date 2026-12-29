import { z } from "zod";

// Validation in the browser must work without dynamic code generation.
z.config({ jitless: true });

export { z };
