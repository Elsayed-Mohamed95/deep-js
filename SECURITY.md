# Security

Deep JS is a static site without player accounts or payments. Progress and code stay in the player's browser.

The website adds visits, the kind of device, and started and finished levels to totals in a Supabase database. No name, id or code is sent. The rules in `stats/setup.sql` let everybody add to the totals and let only the author read them. The key in `js/count.js` is public by design. A key that starts with `sb_secret_` must never be in this repository.

## Report a problem

Use **Report a vulnerability** on the repository's Security tab. If that button is missing, open an issue that says you found a security problem, without the details.

## If something goes wrong

1. **Bad change on the site:** open the last good pull request or commit on GitHub and revert the bad one. The site updates in a few minutes.
2. **Take the site offline:** Settings > Pages > Unpublish site.
3. **Someone got into the GitHub account:** change the password, sign out all other sessions, remove unknown access tokens, SSH keys and apps, and check two-factor authentication. Then compare the site files with the last good commit.
4. **A secret was published:** replace the secret first. Deleting the file is not enough, because the history keeps it.

5. **Someone got into the numbers:** change the password of the user in Supabase, under Authentication > Users. To stop the counting, set `key` in `js/count.js` to an empty text.

## Before every change

Run the checks in `tests/`. They also run on GitHub for every pull request. They go in order and stop at the first failure.
