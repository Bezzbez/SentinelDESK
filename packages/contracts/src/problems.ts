import { z } from 'zod';
import { endpoint } from './endpoint';

/** Only the kind and the place of a fault. Its message could hold something a person wrote. */
export const problems = {
  report: endpoint({
    method: 'POST',
    path: '/problems',
    body: z.strictObject({
      kind: z.string().regex(/^\w{1,60}$/),
      /** The address with everything that names a record taken out. */
      page: z.string().regex(/^\/[a-z/:-]{0,100}$/),
      /** Places in our own scripts, as file:line:column. */
      at: z
        .array(
          z
            .string()
            .max(200)
            .regex(/^[\w./-]+:\d+:\d+$/),
        )
        .max(8),
    }),
    background: true,
  }),
};
