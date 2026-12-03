# Moving KhetBook to another computer (with your data)

Two different things are easy to mix up, and mixing them up is exactly what
causes "I imported the database but my data isn't there" / "import gives an
error":

1. **`khetbook_setup.sql`** — this only creates the empty tables (the
   *structure*) plus a little starter reference data. Running it on a new
   computer gives you a fresh, empty KhetBook — never your actual farms,
   crops, expenses, etc.
2. **A full data dump** — a separate export that contains the *structure
   AND your actual rows*. This is what you need to move real data between
   computers.

So: run `khetbook_setup.sql` once on a brand-new computer to create the
database, and use the steps below whenever you want to carry your real data
over from one computer to another.

## Step 1 — On the computer that HAS your data: export a full dump

Open a terminal (Command Prompt / PowerShell on Windows, Terminal on Mac)
in your MySQL `bin` folder (or make sure `mysqldump` is on your PATH — with
XAMPP that's usually `C:\xampp\mysql\bin` or `/Applications/XAMPP/xamppfiles/bin`), then run:

```bash
mysqldump -u root -p khetbook > khetbook_full_backup.sql
```

- `-u root` — your MySQL username (XAMPP/WAMP default is `root`).
- `-p` — it will prompt for a password (leave it blank + press Enter if your
  local MySQL has no password, which is the XAMPP/WAMP default).
- This creates `khetbook_full_backup.sql`, which contains every table AND
  every row currently in your database.

Copy that file to the new computer (USB drive, email it to yourself,
Google Drive, etc.) along with the rest of the project folder.

## Step 2 — On the new computer: create an empty database, then import the full dump

1. Make sure MySQL/MariaDB is installed and running (XAMPP → start MySQL,
   or WAMP → start).
2. Create an empty database (you only need to do this once):
   ```bash
   mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS khetbook DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```
3. Import the full dump from Step 1 — **not** `khetbook_setup.sql`:
   ```bash
   mysql -u root -p khetbook < khetbook_full_backup.sql
   ```

Your farms, crops, expenses, income, and every other record will now be on
the new computer exactly as they were.

## If the import still throws an error

- **"Unknown database 'khetbook'"** → you skipped Step 2's `CREATE DATABASE`
  line, or ran the import without `khetbook` in the command.
- **A syntax error mentioning `IF NOT EXISTS` near an `ALTER TABLE`** → you
  ran the old `khetbook_setup.sql` file instead of your `khetbook_full_backup.sql`
  dump, on a MySQL/MariaDB version that doesn't support that shorthand.
  `khetbook_setup.sql` has since been rewritten to avoid this syntax
  entirely, so re-download the project files and try again — or just use
  the full dump from Step 1, which doesn't have this problem at all.
- **"Access denied for user 'root'@'localhost'"** → your MySQL username or
  password on the new computer is different from `root` / (blank). Update
  `api/lib/config.php` on that computer to match (`db_user`, `db_pass`).
- **Foreign key errors partway through** → make sure you're importing into
  a *freshly created, empty* `khetbook` database (Step 2.2), not one that
  already has some tables from a previous partial import — drop and
  recreate the database first if in doubt:
  ```bash
  mysql -u root -p -e "DROP DATABASE IF EXISTS khetbook; CREATE DATABASE khetbook DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  ```

## One more thing every "new computer" setup needs

`api/lib/config.php` holds the MySQL host/username/password for **that
specific computer**. The defaults in the project (`root` / blank password /
`127.0.0.1`) match a fresh XAMPP/WAMP install, so most of the time you won't
need to touch it — but if a computer's MySQL is set up differently, edit
`api/lib/config.php` there to match before loading the site.
