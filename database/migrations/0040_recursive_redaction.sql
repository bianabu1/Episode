-- Recursive redaction for run events (EP-0509). Migration 0035 inspected only top-level keys, so a secret
-- nested inside an object or array was stored. This replaces the function so that every object key at any
-- depth is checked, including keys inside arrays. Applied migrations are not edited; this one corrects it.

CREATE OR REPLACE FUNCTION redact_payload(p jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE
AS $$
BEGIN
  IF jsonb_typeof(p) = 'object' THEN
    RETURN coalesce(
      (SELECT jsonb_object_agg(
          e.key,
          CASE WHEN e.key ~* '(secret|token|password|api[_-]?key|authorization)'
               THEN to_jsonb('[redacted]'::text)
               ELSE redact_payload(e.value)
          END)
       FROM jsonb_each(p) AS e),
      '{}'::jsonb);
  ELSIF jsonb_typeof(p) = 'array' THEN
    RETURN coalesce(
      (SELECT jsonb_agg(redact_payload(a.value) ORDER BY a.ord)
       FROM jsonb_array_elements(p) WITH ORDINALITY AS a(value, ord)),
      '[]'::jsonb);
  END IF;
  RETURN p;
END
$$;

REVOKE EXECUTE ON FUNCTION redact_payload(jsonb) FROM PUBLIC;
