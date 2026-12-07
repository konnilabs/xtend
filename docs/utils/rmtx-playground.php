<?php
/** Versioned RMTX requests share the existing size/concurrency/process boundary. */
function docsRmtxPlaygroundHandle($decoded, $repoRoot, $operation) {
    if (!array_key_exists('sourceSyntax', $decoded) || $decoded['sourceSyntax'] === 'rmt-vnext') return;
    $schema = $operation === 'compile'
        ? 'xtend.docs.rmt-playground.compile-response.v2'
        : 'xtend.docs.rmt-playground.lsp-diagnostics-response.v2';
    if ($decoded['sourceSyntax'] !== 'rmtx' || ($decoded['rmtxSyntaxVersion'] ?? '8.0.0') !== '8.0.0') {
        docsRmtPlaygroundJson(['schema' => $schema, 'ok' => false, 'status' => 'unsupported_profile', 'diagnostics' => [
            ['code' => 'docs.rmtx.playground.profile', 'severity' => 'error', 'message' => 'Choose RMT Classic or RMTX source profile 8.0.0.']
        ]], 400);
    }
    $slot = docsRmtPlaygroundAcquireConcurrencySlot($operation, $schema);
    $response = xtendToolingBridgeRequest($repoRoot . '/scripts/rmt_playground_rmtx_bridge.js', $repoRoot, [
        'schema' => 'xtend.compiler.tooling-bridge.v2', 'operation' => $operation,
        'payload' => ['source' => (string) ($decoded['source'] ?? ''), 'backend' => getenv('XTEND_RMT_JIT_MODE') === 'hydrangea' ? 'hydrangea' : 'legacy']
    ], ['nodeBinary' => docsRmtNodeBinary(), 'timeoutSeconds' => 3, 'outputLimit' => 16777216]);
    $result = is_array($response['result'] ?? null) ? $response['result'] : [];
    $nativePreview = $result['nativePreview'] ?? null;
    if (is_array($nativePreview) && isset($nativePreview['planJson'])) {
        // Preserve empty objects and numeric property names in captured native
        // metadata. They are semantic fields, not interchangeable with lists.
        $nativePreview['plan'] = json_decode((string) $nativePreview['planJson']);
        unset($nativePreview['planJson']);
        if (!is_object($nativePreview['plan'])) {
            $nativePreview = ['ok' => false, 'status' => 'invalid_plan', 'diagnostics' => [
                ['severity' => 'error', 'message' => 'The native preview plan could not be decoded.']
            ]];
        }
    }
    docsRmtPlaygroundJson([
        'schema' => $schema, 'ok' => ($response['ok'] ?? false) === true,
        'status' => $response['status'] ?? 'bridge-error',
        'sourceProfile' => ['syntax' => 'rmtx', 'version' => '8.0.0'],
        'languageMode' => 'rmtx', 'filePath' => 'docs/rmt-playground-source.rmtx',
        'diagnostics' => docsRmtPlaygroundNormalizeDiagnostics($response['diagnostics'] ?? []),
        'coreJson' => $result['coreJson'] ?? null,
        'nativePreview' => $nativePreview
    ], 200);
}
