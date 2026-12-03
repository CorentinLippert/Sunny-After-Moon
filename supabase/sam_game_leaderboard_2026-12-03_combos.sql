-- Run once in the Supabase SQL editor (project houwelings-hub) BEFORE merging the Adulthood combo update:
-- with combos, golden cues and MAGIC AND WONDER mode a top run of Adulthood scores about 1 million,
-- which the old limits (max 1,000,000 and 1000 points a second) would reject.
alter table public.sam_game_scores drop constraint if exists sam_game_scores_score_check;
alter table public.sam_game_scores add constraint sam_game_scores_score_check check (score between 0 and 3000000);

create or replace function public.sam_game_submit(p_run uuid, p_name text, p_score integer, p_coins integer, p_deaths integer, p_musician text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare r public.sam_game_runs; v_name text; v_secs double precision; v_id bigint;
  v_min_secs double precision; v_max double precision;
begin
  select * into r from public.sam_game_runs where id = p_run for update;
  if not found or r.used then raise exception 'invalid run'; end if;
  update public.sam_game_runs set used = true where id = p_run;
  v_secs := extract(epoch from now() - r.started_at);
  -- Balkan Booby: 169 s to the finish line, about 160 points a second at most.
  -- Adulthood: 272 s of song after the set-up. Since the combo multiplier + MAGIC AND WONDER mode (2026-12-03)
  -- a perfect bot scores about 0.9-1.1 million, roughly 4000 points a second.
  if r.level = 'adulthood' then v_min_secs := 265; v_max := 50000 + 6000 * v_secs;
  else v_min_secs := 160; v_max := 1000 + 160 * v_secs; end if;
  if v_secs < v_min_secs or v_secs > 3 * 3600 then raise exception 'invalid run time'; end if;
  v_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  if char_length(v_name) < 1 or char_length(v_name) > 16 or v_name !~ '^[[:alnum:] _.!?''-]+$' then
    raise exception 'invalid name';
  end if;
  if p_score is null or p_score < 0 or p_score > least(3000000, v_max) then raise exception 'invalid score'; end if;
  if p_coins is null or p_coins < 0 or p_coins > 567 then raise exception 'invalid coins'; end if;
  if p_deaths is null or p_deaths < 0 or p_deaths > 1000 then raise exception 'invalid deaths'; end if;
  insert into public.sam_game_scores (level, name, score, coins, deaths, musician)
  values (r.level, v_name, p_score, p_coins, p_deaths, left(p_musician, 16))
  returning id into v_id;
  return v_id;
end $$;
