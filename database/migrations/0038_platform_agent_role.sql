-- Separate database role for platform agents (EP-0510; ADR 0060 decision 4, accepted by the owner). The role
-- is a non-login role with no access to tenant tables and no execute on customer functions. Its only grant is
-- read access to the agent registry, which is platform reference data.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'episode_platform') THEN
    CREATE ROLE episode_platform NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO episode_platform;
GRANT SELECT ON agent_versions TO episode_platform;
