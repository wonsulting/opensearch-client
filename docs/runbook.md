# Operational Runbook

Maintainer operations for `wonsulting/opensearch-client`: setup, tests, quality tooling,
CI, a local smoke test, and releases. For the internals these commands exercise, see the
[architecture doc](architecture.md). Every command below was executed while writing this
doc; the "Expected result" lines describe the real output.

## Prerequisites

- **PHP ^8.2** (developed and verified on 8.4).
- **Composer 2.x**.
- **Docker** — only for the optional [smoke test](#local-smoke-test-against-docker-opensearch).

The test suite is pure unit testing via Orchestra Testbench and needs no `.env`, no
running OpenSearch, and no Docker.

## Install

```bash
composer install
```

Expected result: resolves the dependency tree (~137 packages) and ends with
`Generating autoload files`. There is no committed `composer.lock` (it is gitignored), so
each install resolves fresh, and the committed `*.dist` tooling configs are used directly.

## Tests and coverage

```bash
composer test           # ./vendor/bin/phpunit --testdox
composer test-coverage  # ./vendor/bin/phpunit --testdox --coverage-text
```

- `composer test` — expected result: `OK (13 tests, 20 assertions)`, covering the config →
  factory-options translation (`base_uri`, `auth`/`verify` passthrough, `retries` stripping),
  per-name caching, the `InvalidConfigurationException` cases (non-string default, missing
  config, legacy `hosts` key, missing `base_uri`), a real `GuzzleClientFactory` build, a
  no-`E_USER_DEPRECATED` regression, and container resolution through the service provider
  (default-factory fallback + a bound `ClientFactoryInterface` escape hatch).
- `composer test-coverage` — **requires a coverage driver (Xdebug or PCOV)**. With one, it
  prints a text coverage table then `OK`. Without a driver it fails:
  `Warning: No code coverage driver available` → `No tests executed!` → exit code 1. CI
  intentionally runs with `coverage: none`, so coverage is a local-only convenience gated
  on having a driver installed (e.g. `pecl install pcov`, or enable Xdebug).

Notes: `phpunit.xml.dist` sets `requireCoverageMetadata="true"`, so every test class needs
a `#[CoversClass(...)]` attribute or the run fails. `src/ServiceProvider.php` is excluded
from coverage source.

## Style

```bash
composer check-style  # php-cs-fixer, dry-run + diff (non-mutating)
composer fix-style    # php-cs-fixer, applies fixes
```

Both pass `--allow-risky=yes` and lint `src` and `tests` per `.php-cs-fixer.dist.php`
(`@PSR2` plus a large custom rule set, `declare_strict_types` enforced).

- `composer check-style` — expected result: `Found 0 of 4 files that can be fixed` and
  exit code 0 on a clean tree.
- **Known tooling debt:** on current php-cs-fixer (3.9x) the run prints a PHP-version
  advisory (running on 8.4 vs the project floor 8.2) and deprecation notices for four
  configured rule names — `compact_nullable_typehint`, `function_typehint_space`,
  `no_trailing_comma_in_singleline_array`, `visibility_required`. These are warnings only
  (exit 0); modernizing the rule names is tracked separately, not part of this doc.

## Static analysis

```bash
composer analyse  # ./vendor/bin/phpstan analyse
```

Runs PHPStan at `level: max` over `src` only (per `phpstan.neon.dist`). Expected result:
`[OK] No errors`. The project pins `phpstan/phpstan: ^1.6` (PHPStan 2.x exists; upgrading
is out of scope here).

## CI ↔ composer-script mapping

Workflows live in `.github/workflows/`. The three quality workflows trigger on pushes to
`master` and on pull requests targeting `master` (`branches: ['master']`).

| Workflow | Trigger | Runs |
| --- | --- | --- |
| `code-style.yml` | push to `master` + PR → `master` | `composer check-style` (PHP 8.3) |
| `static-analysis.yml` | push to `master` + PR → `master` | `composer analyse` (PHP 8.3) |
| `test.yml` | push to `master` + PR → `master` | matrix install + `composer test` |
| `stale.yml` | daily cron (`0 0 * * *`) | `actions/stale` (mark stale after 30d, close after 7d) |

`test.yml` installs deps per matrix cell with
`composer require --no-interaction orchestra/testbench:^<testbench> phpunit/phpunit:^<phpunit>`
then runs `composer test` (`fail-fast: false`, `coverage: none`). The matrix (Testbench
major encodes the Laravel line — 9 = L11, 10 = L12, 11 = L13):

| PHP | Testbench (Laravel) | PHPUnit |
| --- | --- | --- |
| 8.2 | 9.0 (Laravel 11) | 10.5 |
| 8.3 | 9.0 (Laravel 11) | 11.0 |
| 8.2 | 10.0 (Laravel 12) | 11.0 |
| 8.4 | 10.0 (Laravel 12) | 11.0 |
| 8.3 | 11.0 (Laravel 13) | 12.0 |
| 8.4 | 11.0 (Laravel 13) | 12.0 |

## Local smoke test against Docker OpenSearch

The automated suite never contacts a node, so connectivity is a **manual maintainer
procedure**. Start a single-node OpenSearch:

```bash
docker run -p 9200:9200 -e discovery.type=single-node opensearchproject/opensearch:2
```

Then, from a consuming Laravel app that has this package installed and its config published
(`php artisan vendor:publish --provider="OpenSearch\Laravel\Client\ServiceProvider"`, with
`OPENSEARCH_BASE_URI=http://localhost:9200`), exercise a live call via `php artisan tinker`:

```php
$client = app(OpenSearch\Laravel\Client\ClientBuilderInterface::class)->default();
$client->info();                               // cluster name + version
$client->indices()->create(['index' => 'smoke']);
```

`$client->info()` returning the cluster metadata confirms end-to-end connectivity.

The **client-side half** of this flow — dependencies resolving, config publishing, and
`ClientBuilderInterface` resolving to an `OpenSearch\Client` pointed at
`http://localhost:9200` from the shipped default config — is covered without a running node
and was verified while writing this doc using the package's Testbench harness. Only the live
`info()` / index calls require the Docker node.

## Release process

Releases are SemVer, published to [Packagist](https://packagist.org/packages/wonsulting/opensearch-client)
via the Git tag (Packagist auto-publishes on tag push):

1. Land changes on `master`.
2. Tag: `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. Confirm the new version appears on Packagist.

Existing tags: `0.1.0`, `2.0.0`, `2.0.1`. Per the modernization plan, the `2.x` line is
security-fix only; feature work targets the upcoming `3.x`.

## Support-matrix policy

| Requirement | Supported |
| --- | --- |
| PHP | ≥ 8.2 |
| Laravel (`illuminate/support`) | 11 – 13 |
| OpenSearch (`opensearch-php`) | 2.x |

Laravel 13 requires PHP 8.3 or newer. This mirrors the README compatibility table and the
`composer.json` constraints; keep the three in sync when the matrix changes, and reflect
any change in the `test.yml` CI matrix above.
