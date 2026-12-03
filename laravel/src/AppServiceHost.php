<?php
declare(strict_types=1);
namespace Ccslabs\XTend;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** HTTP adaptation only: routes, CSRF, session and domain validation belong to Laravel. */
final class AppServiceHost {
    public function __construct(private array $manifest, private array $registry, private array $options = []) {}
    public function handle(Request $request, string $serviceId): Response {
        $maxBytes = $this->options['maxRequestBytes'] ?? 1048576;
        if (!is_int($maxBytes) || $maxBytes <= 0 || $maxBytes >= PHP_INT_MAX) throw new \InvalidArgumentException('maxRequestBytes must be a positive integer below PHP_INT_MAX.');
        $declared = $request->headers->get('Content-Length');
        if ($declared !== null && (!ctype_digit((string) $declared) || (float) $declared > $maxBytes)) return response()->json(['error'=>'AppService request body exceeds the configured size limit.'], 413);
        // Laravel's json() eagerly decodes the whole body. Bound the raw read first.
        $stream = $request->getContent(true);
        if (!is_resource($stream)) return response()->json(['error'=>'Invalid AppService request body.'], 400);
        $raw = stream_get_contents($stream, $maxBytes + 1);
        if ($raw === false) return response()->json(['error'=>'Invalid AppService request body.'], 400);
        if (strlen($raw) > $maxBytes) return response()->json(['error'=>'AppService request body exceeds the configured size limit.'], 413);
        try { $body = json_decode($raw, true, 64, JSON_THROW_ON_ERROR); }
        catch (\JsonException) { return response()->json(['error'=>'Invalid AppService request JSON.'], 400); }
        if (!preg_match('/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,191}$/D', $serviceId) || !is_array($body) || !is_string($body['serviceId'] ?? null) || $body['serviceId'] !== $serviceId) return response()->json(['error'=>'Service route mismatch.'], 400);
        $registry = $this->registry;
        foreach ($registry as &$entry) if (isset($entry['invoke']) && is_callable($entry['invoke'])) {
            $handler = $entry['invoke'];
            $entry['invoke'] = static function($input, $context) use ($handler) {
                try { return $handler($input, $context); }
                catch (\Illuminate\Validation\ValidationException $error) {
                    throw new \RmtPhpAppServiceException('Bitte prüfe deine Eingaben.', 'xtend.maraca.app-service.validation', true, ['errorBag'=>$error->errorBag, 'errors'=>$error->errors()], $error);
                } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) {
                    $code = [404=>'unknown',409=>'conflict',422=>'validation',403=>'forbidden'][$error->getStatusCode()] ?? 'internal_error';
                    throw new \RmtPhpAppServiceException($error->getMessage(), 'xtend.maraca.app-service.'.$code, $code !== 'internal_error', [], $error);
                }
            };
        }
        unset($entry);
        $adapter = \createRmtPhpAppServiceAdapter($this->manifest, $registry, $this->options + ['onError'=>static function($error) { report($error); }]);
        $deadline = microtime(true) + ($this->options['timeoutSeconds'] ?? 30);
        $result = $adapter->handleHttpRequest($body, $request->headers->all(), [
            'laravelRequest'=>$request, 'isCancelled'=>fn()=>connection_aborted() || microtime(true) >= $deadline,
        ]);
        if (is_string($result['body'])) { $adapter->dispose(); return response($result['body'], $result['status'], $result['headers']); }
        return response()->stream(function() use ($result, $adapter, $deadline) {
            try {
                foreach ($result['body'] as $chunk) {
                    // The adapter emits its single cancelled terminal frame on
                    // deadline. A writable response must still deliver it.
                    if (connection_aborted()) break;
                    echo $chunk;
                    if (ob_get_level()) ob_flush();
                    flush();
                }
            } finally { $adapter->dispose(); }
        }, $result['status'], $result['headers'] + ['X-Accel-Buffering'=>'no']);
    }
}
