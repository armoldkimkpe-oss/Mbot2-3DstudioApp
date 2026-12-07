# Competition pack reviewer access

The review queue is available only to accounts listed in `public.competition_pack_reviewers`. Regular teacher accounts cannot add themselves or change review decisions.

To grant a developer reviewer access:

1. In the Supabase dashboard for this project, open **Authentication → Users** and copy the intended developer's user ID.
2. In the SQL editor, run this statement with that user ID:

```sql
insert into public.competition_pack_reviewers (user_id)
values ('00000000-0000-0000-0000-000000000000'::uuid)
on conflict (user_id) do nothing;
```

After granting access, have the developer reload the classroom app. The review panel appears after the app confirms the account's reviewer grant.

To revoke reviewer access, run:

```sql
delete from public.competition_pack_reviewers
where user_id = '00000000-0000-0000-0000-000000000000'::uuid;
```

Run these statements as a project owner in the Supabase SQL editor. Do not add a client-side role toggle or expose a service-role key in the app.
