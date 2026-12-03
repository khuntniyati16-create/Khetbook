# KhetBook — Setup

**Stack:** static HTML/CSS/JS frontend + PHP 8+ / MySQL 5.7+ backend.

## 1. Install
- Copy the whole `khetbook/` folder into your PHP host (XAMPP `htdocs/`, LAMP `/var/www/html/`, or shared hosting `public_html/`).
- Ensure PHP has PDO + `pdo_mysql` enabled (default in XAMPP).

## 2. Create the database
Import `db/schema.sql` via phpMyAdmin, or from CLI:

```bash
mysql -u root -p < db/schema.sql
```

## 3. Configure credentials
Edit `api/lib/config.php` and set your MySQL host / user / password.
Default assumes XAMPP (`root` with empty password).

## 4. Open in browser
- Landing:   `http://localhost/khetbook/index.html`
- Register a farmer, log in, then add a farm on **Farm Details** so
  Crops / Expenses / Income can attach records to it.

## Fixes & new features in this build
- Login / Register buttons now actually submit to `api/login.php` /
  `api/register.php` (they were dead `<a>` links before).
- **Profile modal** opens from the dashboard avatar, the sidebar user card,
  or any element marked `data-open-profile`. Loads from `api/profile.php`
  and saves via `api/profile_update.php`.
- **Profit & Loss is per-farm.** `api/profit_loss.php` returns income,
  expenses, profit and margin for each farm plus an overall total.
  The Profit & Loss page and dashboard render a card per farm.
- **Yearly income** breakdown at `api/profit_loss.php?yearly=1`, rendered
  on the Income page and dashboard.
- Farm switcher in the topbar so all pages scope to the active farm.
- Toast notifications and confirmation UX for all writes.

## API endpoints
| Path | Methods | Purpose |
|---|---|---|
| `api/register.php` | POST | Create user |
| `api/login.php`    | POST | Session login |
| `api/logout.php`   | POST | Destroy session |
| `api/profile.php`  | GET  | Current user |
| `api/profile_update.php` | POST | Edit name / state |
| `api/farms.php`    | GET / POST / DELETE | Farm CRUD |
| `api/crops.php`    | GET / POST / DELETE | Crop CRUD (scope by `?farm_id=`) |
| `api/expenses.php` | GET / POST / DELETE | Expense CRUD |
| `api/incomes.php`  | GET / POST / DELETE | Income CRUD |
| `api/profit_loss.php` | GET | Per-farm P&L; `?year=YYYY` or `?yearly=1` |

All endpoints return JSON and require a session cookie (except register/login).

## Admin panel additions
- Separate admin pages, one per client module, each listing every farmer's records with search, Edit and Delete: Farms, Crops, Harvest, Expenses, Income, Inventory, Labour, Market Prices (admin/*.html + admin/api/*.php).
  with search, **Edit** (modal) and **Delete** actions (`admin/api/farms.php`, `admin/api/crops.php`).
- **Website Settings** (`admin/settings.html`): separate Title form and Logo form with live preview.
  (auto-created) and applied to all pages through `js/brand.js` / `api/site_settings.php`. Logos are saved in `uploads/`
  (make sure that folder is writable).

## Languages (English / ગુજરાતી / हिन्दी)
- Every client page and every admin page loads `js/i18n-dict.js` (words) and `js/i18n.js` (engine).
- Buttons: landing top bar, above the Log in / Register box, dashboard top bar, bottom of the side menu,
  admin top bar and admin login page. First-time visitors on the farmer site also get a big
  "choose your language" screen.
- The choice is saved in the browser (`khetbook_lang`) and is shared by the website and the admin panel.
- To translate a new word/sentence: add one line in `js/i18n-dict.js` → `"English text": ["ગુજરાતી", "हिन्दी"],`
  (sentences with numbers go in `KB_PATTERNS` at the bottom of that file).
- Brand name (set in Admin > Website Settings) and data typed by users (farm names, crop names not in the
  dictionary, worker names) are shown as typed.
