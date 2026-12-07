# Competition pack reviewer access

The database includes a reviewer queue and reviewer access table, but the current classroom interface does not include a reviewer panel. Granting this role alone will not add a review screen. Keep the queue unused during the classroom pilot unless the reviewer UI is implemented and tested.

The review queue is available only to accounts listed in `public.competition_pack_reviewers`. Regular teacher accounts cannot add themselves or change review decisions.

To grant a developer reviewer access:

1. In the Supabase dashboard for this project, open **Authentication → Users** and copy the intended developer's user ID.
2. In the SQL editor, run this statement with that user ID:

```sql
insert into public.competition_pack_reviewers (user_id)
values ('00000000-0000-0000-0000-000000000000'::uuid)
on conflict (user_id) do nothing;
```

After granting access, the account can use the database permissions for the review queue. A classroom review panel must be implemented before a reviewer can work through the queue in the app.

To revoke reviewer access, run:

```sql
delete from public.competition_pack_reviewers
where user_id = '00000000-0000-0000-0000-000000000000'::uuid;
```

Run these statements as a project owner in the Supabase SQL editor. Do not add a client-side role toggle or expose a service-role key in the app.
