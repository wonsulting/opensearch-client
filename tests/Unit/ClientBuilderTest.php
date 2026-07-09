<?php declare(strict_types=1);

namespace OpenSearch\Laravel\Client\Tests\Unit;

use OpenSearch\Client;
use OpenSearch\ClientFactoryInterface;
use OpenSearch\Laravel\Client\ClientBuilder;
use OpenSearch\Laravel\Client\ClientBuilderInterface;
use OpenSearch\Laravel\Client\InvalidConfigurationException;
use OpenSearch\Laravel\Client\ServiceProvider;
use Orchestra\Testbench\TestCase;
use PHPUnit\Framework\Attributes\CoversClass;

#[CoversClass(ClientBuilder::class)]
#[CoversClass(InvalidConfigurationException::class)]
final class ClientBuilderTest extends TestCase
{
    private ClientFactoryInterface $factory;

    private ClientBuilder $clientBuilder;

    /**
     * @param \Illuminate\Foundation\Application $app
     *
     * @return array<int, class-string>
     */
    protected function getPackageProviders($app): array
    {
        return [ServiceProvider::class];
    }

    protected function setUp(): void
    {
        parent::setUp();

        $this->app['config']->set('opensearch.client', [
            'default' => 'read',
            'connections' => [
                'read' => [
                    'base_uri' => 'https://read.io',
                ],
                'write' => [
                    'base_uri' => 'https://write.io',
                    'auth' => ['user', 'secret'],
                    'verify' => false,
                    'retries' => 3,
                ],
                'legacy' => [
                    'hosts' => ['https://legacy.io'],
                ],
                'no_uri' => [
                    'verify' => false,
                ],
            ],
        ]);

        $this->factory = $this->recordingFactory();
        $this->clientBuilder = new ClientBuilder($this->app['config'], $this->factory);
    }

    /**
     * A fake factory that records the options it is handed and returns a
     * constructor-less Client stub, so we can assert the translation from
     * connection config to factory options without touching the SDK transport.
     */
    private function recordingFactory(): ClientFactoryInterface
    {
        $factory = new class implements ClientFactoryInterface {
            /**
             * @var array<string, mixed>|null
             */
            public ?array $captured = null;

            public Client $client;

            public function create(array $options): Client
            {
                $this->captured = $options;

                return $this->client;
            }
        };
        $factory->client = $this->createStub(Client::class);

        return $factory;
    }

    public function test_default_connection_is_built_from_the_configured_default_name(): void
    {
        $client = $this->clientBuilder->default();

        $this->assertSame($this->factory->client, $client);
        $this->assertSame('https://read.io', $this->factory->captured['base_uri']);
    }

    public function test_named_connection_options_are_passed_through_to_the_factory(): void
    {
        $this->clientBuilder->connection('write');

        $this->assertSame('https://write.io', $this->factory->captured['base_uri']);
        $this->assertSame(['user', 'secret'], $this->factory->captured['auth']);
        $this->assertFalse($this->factory->captured['verify']);
    }

    public function test_retries_is_stripped_from_the_factory_options(): void
    {
        $this->clientBuilder->connection('write');

        $this->assertArrayNotHasKey('retries', $this->factory->captured);
    }

    public function test_same_connection_returns_the_cached_instance(): void
    {
        $first = $this->clientBuilder->connection('read');
        $second = $this->clientBuilder->connection('read');

        $this->assertSame($first, $second);
    }

    public function test_default_and_named_connection_share_the_cache(): void
    {
        $this->assertSame(
            $this->clientBuilder->default(),
            $this->clientBuilder->connection('read'),
        );
    }

    public function test_distinct_connection_names_get_distinct_cached_clients(): void
    {
        // The shared recordingFactory() returns one stub for every call, so it cannot
        // distinguish clients by name; this local factory hands back a fresh stub per
        // create() and counts calls. The closure is bound to this TestCase's scope, so
        // it can reach the protected createStub() that an anonymous class cannot.
        $makeClient = fn (): Client => $this->createStub(Client::class);
        $factory = new class($makeClient) implements ClientFactoryInterface {
            public int $calls = 0;

            public function __construct(private \Closure $make)
            {
            }

            public function create(array $options): Client
            {
                $this->calls++;

                return ($this->make)();
            }
        };
        $builder = new ClientBuilder($this->app['config'], $factory);

        $read = $builder->connection('read');
        $readAgain = $builder->connection('read');
        $write = $builder->connection('write');

        $this->assertSame($read, $readAgain);   // per-name cache hit — "read" built once
        $this->assertNotSame($read, $write);    // distinct name → distinct client
        $this->assertSame(2, $factory->calls);  // "read" and "write" each built exactly once
    }

    public function test_exception_is_thrown_when_the_default_name_is_not_a_string(): void
    {
        $this->app['config']->set('opensearch.client.default', ['not-a-string']);

        $this->expectException(InvalidConfigurationException::class);
        $this->clientBuilder->default();
    }

    public function test_exception_is_thrown_when_the_connection_config_is_missing(): void
    {
        $this->expectException(InvalidConfigurationException::class);
        $this->clientBuilder->connection('does-not-exist');
    }

    public function test_exception_is_thrown_when_a_connection_uses_the_legacy_hosts_key(): void
    {
        $this->expectException(InvalidConfigurationException::class);
        $this->expectExceptionMessageMatches('/"hosts" key.+"base_uri"/s');
        $this->clientBuilder->connection('legacy');
    }

    public function test_exception_is_thrown_when_base_uri_is_missing(): void
    {
        $this->expectException(InvalidConfigurationException::class);
        $this->expectExceptionMessageMatches('/base_uri/');
        $this->clientBuilder->connection('no_uri');
    }

    public function test_default_factory_builds_a_real_opensearch_client(): void
    {
        $builder = new ClientBuilder($this->app['config']);

        $this->assertInstanceOf(Client::class, $builder->connection('read'));
    }

    public function test_no_deprecation_notice_is_emitted_when_building_a_client(): void
    {
        $builder = new ClientBuilder($this->app['config']);

        $deprecations = [];
        set_error_handler(
            static function (int $errno, string $errstr) use (&$deprecations): bool {
                $deprecations[] = $errstr;

                return true;
            },
            \E_USER_DEPRECATED,
        );

        try {
            $builder->connection('read');
        } finally {
            restore_error_handler();
        }

        $this->assertSame([], $deprecations);
    }

    public function test_container_resolves_the_builder_with_the_default_factory(): void
    {
        // No ClientFactoryInterface is bound, so the container injects null for the
        // optional dependency and the builder falls back to GuzzleClientFactory.
        $builder = $this->app->make(ClientBuilderInterface::class);

        $this->assertInstanceOf(ClientBuilder::class, $builder);
        $this->assertInstanceOf(Client::class, $builder->connection('read'));
    }

    public function test_container_injects_a_bound_client_factory(): void
    {
        $factory = $this->recordingFactory();
        $this->app->instance(ClientFactoryInterface::class, $factory);

        $client = $this->app->make(ClientBuilderInterface::class)->connection('read');

        $this->assertSame($factory->client, $client);
        $this->assertSame('https://read.io', $factory->captured['base_uri']);
    }
}
