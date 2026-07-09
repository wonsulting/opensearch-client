<?php declare(strict_types=1);

namespace OpenSearch\Laravel\Client\Tests\Unit;

use OpenSearch\Laravel\Client\ClientBuilder;
use OpenSearch\Laravel\Client\ClientBuilderInterface;
use OpenSearch\Laravel\Client\ServiceProvider;
use Orchestra\Testbench\TestCase;
use PHPUnit\Framework\Attributes\CoversNothing;

// ServiceProvider is excluded from the coverage <source>, so a #[CoversClass(ServiceProvider::class)]
// would be an unexercised covers-target flagged risky under beStrictAboutCoverageMetadata during
// composer test-coverage. #[CoversNothing] satisfies requireCoverageMetadata and stays non-risky.
#[CoversNothing]
final class ServiceProviderTest extends TestCase
{
    /**
     * @param \Illuminate\Foundation\Application $app
     *
     * @return array<int, class-string>
     */
    protected function getPackageProviders($app): array
    {
        return [ServiceProvider::class];
    }

    public function test_client_builder_interface_resolves_to_client_builder_singleton(): void
    {
        $first = $this->app->make(ClientBuilderInterface::class);
        $second = $this->app->make(ClientBuilderInterface::class);

        $this->assertInstanceOf(ClientBuilder::class, $first);
        $this->assertSame($first, $second);
    }

    public function test_default_config_is_merged(): void
    {
        // No config is seeded here, so these values come from the provider's mergeConfigFrom().
        // Assert presence/type rather than literal values to avoid coupling to the absence of
        // the OPENSEARCH_CONNECTION / OPENSEARCH_BASE_URI env vars.
        $config = $this->app['config'];

        $this->assertIsString($config->get('opensearch.client.default'));
        $this->assertIsString($config->get('opensearch.client.connections.default.base_uri'));
        $this->assertNotSame('', $config->get('opensearch.client.connections.default.base_uri'));
    }
}
