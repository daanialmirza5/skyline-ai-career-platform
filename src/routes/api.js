// Router whose handlers may simply `return` a value (sent as JSON) or throw an HttpError.
import { Router } from 'express';

export function router() {
  const r = Router();
  for (const m of ['get', 'post', 'put', 'delete', 'patch']) {
    const orig = r[m].bind(r);
    r[m] = (path, ...handlers) => {
      const last = handlers.pop();
      const wrapped = (req, res, next) => Promise.resolve()
        .then(() => last(req, res, next))
        .then((v) => { if (!res.headersSent && v !== undefined) res.json(v); })
        .catch(next);
      return orig(path, ...handlers, wrapped);
    };
  }
  return r;
}
