<?php declare(strict_types=1);

namespace OpenSearch\Laravel\Client;

use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\ServiceProvider as AbstractServiceProvider;

final class ServiceProvider extends AbstractServiceProvider
{
    private string $configPath;

    /**
     * {@inheritDoc}
     */
    public function __construct(Application $app)
    {
        parent::__construct($app);

        $this->configPath = dirname(__DIR__) . '/config/opensearch.client.php';
    }

    /**
     * {@inheritDoc}
     */
    public function register(): void
    {
        $this->mergeConfigFrom(
            $this->configPath,
            basename($this->configPath, '.php')
        );

        $this->app->singletonIf(ClientBuilderInterface::class, ClientBuilder::class);
    }

    public function boot(): void
    {
        $this->publishes([
            $this->configPath => config_path(basename($this->configPath)),
        ]);
    }
}
