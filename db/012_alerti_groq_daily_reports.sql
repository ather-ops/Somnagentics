-- Alerti daily AI report runner: Supabase Cron -> Vercel -> Groq -> Resend.
-- Requires GROQ_API_KEY in Vercel Production and the existing
-- alerti_scheduler_secret in Supabase Vault.
-- This job claims at most one due workspace per minute. The report endpoint
-- performs claim, AI generation, delivery, and ledger updates in one workflow.

select cron.schedule(
  'alerti-daily-reports-every-minute',
  '* * * * *',
  $$
    select net.http_post(
      url := 'https://atherva-automations.vercel.app/api/internal/alerti/reports',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          select decrypted_secret
            from vault.decrypted_secrets
           where name = 'alerti_scheduler_secret'
           limit 1
        )
      ),
      body := '{"action":"run"}'::jsonb,
      timeout_milliseconds := 40000
    );
  $$
);

-- Verify:
-- select jobid, jobname, schedule, active
-- from cron.job
-- where jobname = 'alerti-daily-reports-every-minute';
--
-- select *
-- from cron.job_run_details
-- where jobid = (
--   select jobid from cron.job
--   where jobname = 'alerti-daily-reports-every-minute'
-- )
-- order by start_time desc
-- limit 10;
