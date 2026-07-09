# Architecture

Maintainer-facing reference for `wonsulting/opensearch-client`. For consumer-facing
installation, configuration, and usage, see the [README](../README.md).

## Purpose

A thin Laravel integration for the official [opensearch-php](https://github.com/opensearch-project/opensearch-php)
SDK. Its only job is to resolve a named connection's configuration and hand back a
cached `OpenSearch\Client` instance through Laravel's service container. It is **not** a
query builder, ODM, or migration tool — once you hold the `OpenSearch\Client` you are
talking to the SDK directly.

The entire package is four source classes, one config file, and one unit test.

## Directory layout

```
src/
  ClientBuilderInterface.php        # the contract consumers type-hint
  ClientBuilder.php                 # the default implementation
  InvalidConfigurationException.php # thrown on invalid/legacy connection config
  ServiceProvider.php               # Laravel registration + config publishing
config/
  opensearch.client.php             # publishable/mergeable default config
tests/Unit/
  ClientBuilderTest.php             # PHPUnit + Orchestra Testbench
.github/workflows/                  # CI: code-style, static-analysis, test, stale
```

Root also holds the tooling configs (`composer.json`, `phpunit.xml.dist`,
`phpstan.neon.dist`, `.php-cs-fixer.dist.php`) documented in the [runbook](runbook.md).
There is deliberately no Facade, no `Console/`, and no `Http/` — the surface area is an
interface, its implementation, a small exception, and a service provider.

PSR-4 root namespace: `OpenSearch\Laravel\Client\` → `src/`.

## The three classes

### `ClientBuilderInterface` (`src/ClientBuilderInterface.php`)

The contract. This is the type consumers should type-hint to resolve a client from the
container.

```php
interface ClientBuilderInterface
{
    public function default(): Client;

    public function connection(string $name): Client;
}
```

- `default(): Client` — a client for the configured default connection.
- `connection(string $name): Client` — a client for the named connection.

Both return the SDK's `OpenSearch\Client`, not a package-specific type.

### `ClientBuilder` (`src/ClientBuilder.php`)

The default implementation, bound to the interface by the service provider.

- **Constructor:** injects `Illuminate\Contracts\Config\Repository $config` and an optional
  `?OpenSearch\ClientFactoryInterface $factory = null`. Both are resolved by the container
  when the service provider's `singletonIf` binding builds this class (see
  [Registration / DI flow](#registration--di-flow)).
- `protected array $cache = [];` — a per-instance map of built clients, keyed by connection
  name.
- `default()` — reads `opensearch.client.default` from config, throws
  `InvalidConfigurationException('Default connection name is invalid or missing.')` if it is
  not a string, then delegates to `connection($name)`. Because it delegates, the default
  client is cached under its *resolved* name (e.g. `default`), not a literal `'default'`.
- `connection(string $name)` — cache-first: returns `$this->cache[$name]` if present;
  otherwise reads `opensearch.client.connections.{$name}` and, throwing
  `InvalidConfigurationException` on any of these, builds and caches a client:
  - config missing / not an array → *"Configuration for connection {$name} is invalid or missing."*
  - a legacy **`hosts`** key is present → an actionable error (the PSR-18 API expresses exactly
    one `base_uri`; a `hosts` list cannot be represented and must not be silently dropped).
  - `base_uri` missing / empty / not a string.

  It then pops `retries` from the options (mapping it to the factory's `maxRetries`), and builds
  the client via the injected factory, or `new OpenSearch\GuzzleClientFactory($maxRetries)` when
  none was bound: `$factory->create($options)`.

### `InvalidConfigurationException` (`src/InvalidConfigurationException.php`)

A `final` `extends \InvalidArgumentException`. Raised by `ClientBuilder` for every
misconfiguration case above, replacing the previous ad-hoc `\ErrorException`.

### `ServiceProvider` (`src/ServiceProvider.php`)

A `final` provider registered via Laravel package auto-discovery.

- `register()` — merges the package config under the `opensearch.client` key
  (`mergeConfigFrom`), then binds the interface to the implementation with
  `singletonIf(ClientBuilderInterface::class, ClientBuilder::class)`.
- `boot()` — registers `config/opensearch.client.php` for publishing to the app's
  `config/opensearch.client.php`.

## Registration / DI flow

1. **Auto-discovery.** `composer.json` declares the provider under
   `extra.laravel.providers`, so Laravel registers `ServiceProvider` automatically — no
   `config/app.php` entry is required.
2. **Config merge.** `register()` calls `mergeConfigFrom(<pkg>/config/opensearch.client.php,
   'opensearch.client')`, exposing the package defaults under `config('opensearch.client.*')`.
   A consumer's published file overrides these.
3. **Binding.** `register()` uses **`singletonIf`**, not `singleton`. The binding is only
   registered if `ClientBuilderInterface` is not already bound, which lets a consumer
   register their own implementation first (in an earlier-loaded provider) and have this
   package defer to it. The README documents that override path.
4. **Resolution.** A consumer type-hints `ClientBuilderInterface` (constructor/method
   injection or `app(ClientBuilderInterface::class)`) and calls `default()` or
   `connection('name')` to obtain an `OpenSearch\Client`.
5. **Factory escape hatch.** When the container builds `ClientBuilder` it auto-wires the
   constructor: `Illuminate\Contracts\Config\Repository` resolves via its core `config` alias,
   and the optional `?OpenSearch\ClientFactoryInterface $factory` resolves to whatever is bound
   to that interface — or to `null` when nothing is bound (the container returns the default
   because the parameter is nullable and unbound interfaces are not instantiable). An app that
   binds its own `ClientFactoryInterface` (Symfony HTTP client, AWS SigV4 signing, a logger)
   before first resolution has that factory injected instead of the default `GuzzleClientFactory`.

Because the binding is a singleton, exactly one `ClientBuilder` — and therefore one client
cache — exists per application instance. This is verified in the test suite: resolving
`ClientBuilderInterface` twice returns the same instance.

## Config schema reference

`config/opensearch.client.php`:

```php
return [
    'default' => env('OPENSEARCH_CONNECTION', 'default'),
    'connections' => [
        'default' => [
            'base_uri' => env('OPENSEARCH_BASE_URI', 'http://localhost:9200'),
        ],
    ],
];
```

| Config key | Default | Env var |
| --- | --- | --- |
| `opensearch.client.default` | `'default'` | `OPENSEARCH_CONNECTION` |
| `opensearch.client.connections.<name>` | `{ ... }` (factory options array) | — |
| `opensearch.client.connections.default.base_uri` | `'http://localhost:9200'` | `OPENSEARCH_BASE_URI` |

- `default` must be a string, or `default()` throws.
- Each entry under `connections` is the options array for the SDK's PSR-18
  `OpenSearch\GuzzleClientFactory::create()`:
  - `base_uri` — **required**, a single URI with an explicit scheme.
  - `auth`, `verify`, and any other Guzzle request option pass straight through.
  - `retries` — the one package-level key; popped from the options and applied as the
    factory's `maxRetries` constructor argument (never sent to Guzzle). Honored only on the
    default `GuzzleClientFactory` path; a bound custom factory owns its own retry policy.
- The legacy multi-host `hosts` key is **removed**. A connection that still contains it throws
  `InvalidConfigurationException` — the new API expresses exactly one host per connection, so a
  `hosts` list cannot be represented and is never silently truncated.

## Multi-connection and per-name caching semantics

- **Same name twice → identical instance.** The second `connection($name)` call hits the
  cache and returns the exact same `OpenSearch\Client` object. Config for a name is read
  only once, at first build.
- **Different name → separate build and cache slot.** Each distinct name gets its own
  factory `create()` build and its own cached client; the clients are independent objects.
- **`default()` shares the cache.** `default()` resolves the name then calls
  `connection($name)`, so `default()` and `connection('<that name>')` return the same
  cached object. (Verified in the test suite.)

### Octane note

The cache is per-`ClientBuilder`-instance, and the builder is a **singleton**, so there is
one client cache per application instance. Under [Laravel Octane](https://laravel.com/docs/octane)
the container and its singletons persist for the life of a worker across many requests.
Consequences:

- Built clients are cached per worker and reused across requests — good for throughput,
  and the intended behavior.
- **Mutating `config('opensearch.client.*')` at runtime will not rebuild an
  already-cached client.** The `isset($this->cache[$name])` short-circuit returns the
  stale instance. There is no cache flush/invalidation method. Config changes take effect
  only for names not yet built, or after the worker (and its singleton) is recycled.

## Underlying SDK

All client construction is delegated to the SDK's PSR-18 factory API — by default
`OpenSearch\GuzzleClientFactory::create()`, or a custom `OpenSearch\ClientFactoryInterface`
when one is bound. This package only selects the options array by connection name, maps
`retries` to the factory's `maxRetries`, and caches the result. The SDK is pinned in
`composer.json` as `opensearch-project/opensearch-php: ^2.6`, and `guzzlehttp/guzzle: ^7.8`
provides the PSR-18 client the default factory needs.

## History

**v3.0.0** migrated off the SDK's `OpenSearch\ClientBuilder`, which is hard-deprecated in
opensearch-php 2.4.0 (fires `E_USER_DEPRECATED` on class load) and removed in SDK 3.0, to the
PSR-18 factory API. That was a deliberate config break: the per-connection `hosts` array became
a single `base_uri`, and the `OPENSEARCH_HOST` env var became `OPENSEARCH_BASE_URI`. The
`ClientBuilderInterface` contract was left unchanged, so consumer code kept working.
