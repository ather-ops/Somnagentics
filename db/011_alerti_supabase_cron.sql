-- Alerti scheduler migration: Supabase Cron -> Vercel internal monitor API.
-- Prerequisite: create a Vault secret named 'alerti_scheduler_secret' whose value
-- exactly matches Vercel's ALERTI_SCHEDULER_SECRET production environment variable.
-- Do not put the bearer token directly in this file or in cron.job.command.

create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault;

-- Re-running cron.schedule with the same job name replaces the existing schedule.
select cron.schedule(
  'alerti-monitor-every-minute',
  '* * * * *',
  $$
    select net.http_post(
      url := 'https://atherva-automations.vercel.app/api/internal/alerti/monitor',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          select decrypted_secret
            from vault.decrypted_secrets
           where name = 'alerti_scheduler_secret'
           limit 1
        )
      ),
      body := '{"limit":1}'::jsonb,
      timeout_milliseconds := 10000
    );
  $$
);

-- Verify the scheduled job:
-- select jobid, jobname, schedule, active from cron.job
-- where jobname = 'alerti-monitor-every-minute';
--
-- Inspect recent execution records:
-- select *
-- from cron.job_run_details
-- where jobid = (select jobid from cron.job where jobname = 'alerti-monitor-every-minute')
-- order by start_time desc
-- limit 10;
--
-- pg_net requests are asynchronous. Inspect recent HTTP responses:
-- select id, status_code, content, timed_out, error_msg, created
-- from net._http_response
-- order by created desc
-- limit 20;
