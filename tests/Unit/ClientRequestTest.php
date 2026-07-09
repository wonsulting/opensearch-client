<?php declare(strict_types=1);

namespace OpenSearch\Laravel\Client\Tests\Unit;

use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Response;
use OpenSearch\Laravel\Client\ClientBuilder;
use OpenSearch\Laravel\Client\ServiceProvider;
use Orchestra\Testbench\TestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use Psr\Http\Message\RequestInterface;

#[CoversClass(ClientBuilder::class)]
final class ClientRequestTest extends TestCase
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

    public function test_the_built_client_issues_an_authenticated_request_to_the_configured_base_uri(): void
    {
        $captured = null;

        // The Guzzle factory unconditionally overwrites the "handler" config key, so a
        // MockHandler cannot be injected; a short-circuiting "middleware" closure is the
        // injection point. It must be Guzzle-shaped — callable(callable $handler): callable —
        // and the inner handler returns a canned response without calling $handler, so no
        // network I/O happens. The request it receives is fully prepared by Guzzle: the URI
        // resolved against base_uri and the Authorization header applied from the auth option.
        $this->app['config']->set('opensearch.client', [
            'default' => 'probe',
            'connections' => [
                'probe' => [
                    'base_uri' => 'https://search.example.test:9200',
                    'auth' => ['opensearch', 's3cr3t'],
                    // Storing a closure in config is only safe because test config is never
                    // config:cache'd (caching would try to serialize the closure and fail).
                    'middleware' => static function (callable $handler) use (&$captured): callable {
                        return static function (RequestInterface $request, array $options) use (&$captured) {
                            $captured = $request;

                            return Create::promiseFor(
                                new Response(200, ['Content-Type' => 'application/json'], '{}'),
                            );
                        };
                    },
                ],
            ],
        ]);

        $builder = new ClientBuilder($this->app['config']);
        $builder->connection('probe')->info();

        $this->assertNotNull($captured);
        $this->assertSame('GET', $captured->getMethod());
        $this->assertSame('https://search.example.test:9200/', (string) $captured->getUri());
        $this->assertSame(
            'Basic ' . base64_encode('opensearch:s3cr3t'),
            $captured->getHeaderLine('Authorization'),
        );
    }
}
