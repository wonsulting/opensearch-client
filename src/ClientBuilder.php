<?php declare(strict_types=1);

namespace OpenSearch\Laravel\Client;

use Illuminate\Contracts\Config\Repository;
use OpenSearch\Client;
use OpenSearch\ClientFactoryInterface;
use OpenSearch\GuzzleClientFactory;

class ClientBuilder implements ClientBuilderInterface
{
    /**
     * @var array<string, Client>
     */
    protected array $cache = [];

    public function __construct(
        private readonly Repository $config,
        private readonly ?ClientFactoryInterface $factory = null,
    ) {
    }

    public function default(): Client
    {
        $name = $this->config->get('opensearch.client.default');

        if (!is_string($name)) {
            throw new InvalidConfigurationException('Default connection name is invalid or missing.');
        }

        return $this->connection($name);
    }

    public function connection(string $name): Client
    {
        if (isset($this->cache[$name])) {
            return $this->cache[$name];
        }

        $options = $this->config->get('opensearch.client.connections.' . $name);

        if (!is_array($options)) {
            throw new InvalidConfigurationException(sprintf(
                'Configuration for connection %s is invalid or missing.',
                $name
            ));
        }

        // Config values are mixed; normalize to the string-keyed options array the factory expects.
        $options = array_combine(
            array_map(strval(...), array_keys($options)),
            array_values($options),
        );

        if (array_key_exists('hosts', $options)) {
            throw new InvalidConfigurationException(sprintf(
                'Connection %s uses the removed "hosts" key. opensearch-client v3 accepts a single '
                . '"base_uri" per connection, so a "hosts" list cannot be expressed. Replace '
                . '"\'hosts\' => [\'host1\', \'host2\']" with "\'base_uri\' => \'https://host1:9200\'"; '
                . 'for multiple hosts, front them with a load balancer or bind your own '
                . 'OpenSearch\ClientFactoryInterface.',
                $name
            ));
        }

        if (!isset($options['base_uri']) || !is_string($options['base_uri']) || $options['base_uri'] === '') {
            throw new InvalidConfigurationException(sprintf(
                'Connection %s is missing a valid "base_uri" (a non-empty string such as "https://localhost:9200").',
                $name
            ));
        }

        $retries = $options['retries'] ?? null;
        $maxRetries = is_numeric($retries) ? (int) $retries : 0;
        unset($options['retries']);

        $factory = $this->factory ?? new GuzzleClientFactory($maxRetries);
        $client = $factory->create($options);
        $this->cache[$name] = $client;

        return $client;
    }
}
