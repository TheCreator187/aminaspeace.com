<?php
/**
 * Pure Capital — Application Submission Handler
 * Saves each application to submissions/ as an individual JSON file.
 */

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
    exit;
}

$submissionsDir = __DIR__ . '/submissions';

if (!is_dir($submissionsDir)) {
    if (!mkdir($submissionsDir, 0750, true)) {
        http_response_code(500);
        echo json_encode(['success' => false, 'message' => 'Unable to create submissions directory.']);
        exit;
    }
}

$required = ['first_name', 'last_name', 'email', 'phone', 'business_name', 'funding_amount'];

foreach ($required as $field) {
    if (empty(trim($_POST[$field] ?? ''))) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Please fill in all required fields.']);
        exit;
    }
}

function sanitize(string $value): string {
    return htmlspecialchars(strip_tags(trim($value)), ENT_QUOTES, 'UTF-8');
}


function looksLikeSpam(array $fields, string $userAgent): bool {
    $textFields = ["first_name", "last_name", "business_name", "message"];
    $patterns = [
        "/https?:\/\//i",
        "/\b[a-z0-9-]+\.(org|com|net|xyz|click|top|ru|su|info|biz)\b/i",
        "/BALANCE|USD\s*[⇒=>]|graph\.org/i",
        "/[\x{1F300}-\x{1FAFF}]/u",
    ];
    foreach ($textFields as $field) {
        $val = trim($fields[$field] ?? "");
        if ($val === "") {
            continue;
        }
        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $val)) {
                return true;
            }
        }
    }
    $disposable = ["wshu.net", "mailinator.com", "guerrillamail.com", "tempmail.com", "yopmail.com", "10minutemail.com"];
    $email = strtolower(trim($fields["email"] ?? ""));
    $domain = substr(strrchr($email, "@") ?: "", 1);
    if ($domain !== "" && in_array($domain, $disposable, true)) {
        return true;
    }
    if (preg_match("/headless|phantomjs|selenium|puppeteer|playwright|curl\/|python-requests/i", $userAgent)) {
        return true;
    }
    $digits = preg_replace("/\D/", "", $fields["phone"] ?? "");
    if ($digits !== "" && (strlen($digits) < 10 || strlen($digits) > 11)) {
        return true;
    }
    return false;
}

function sanitizeEmail(string $value): string {
    $email = filter_var(trim($value), FILTER_SANITIZE_EMAIL);
    return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : '';
}

$email = sanitizeEmail($_POST['email'] ?? '');
if ($email === '') {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Please enter a valid email address.']);
    exit;
}

$spamProbe = [
    'first_name' => trim($_POST['first_name'] ?? ''),
    'last_name' => trim($_POST['last_name'] ?? ''),
    'business_name' => trim($_POST['business_name'] ?? ''),
    'message' => trim($_POST['message'] ?? ''),
    'email' => $email,
    'phone' => trim($_POST['phone'] ?? ''),
];
if (looksLikeSpam($spamProbe, $_SERVER['HTTP_USER_AGENT'] ?? '')) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'We could not process your application online. Please call us directly.']);
    exit;
}

$sourcePage = trim($_POST['source_page'] ?? '');
if ($sourcePage === 'apply.html' && empty(trim($_POST['ssn'] ?? ''))) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Please enter your Social Security Number.']);
    exit;
}

if (!empty($_POST['ssn'])) {
    $ssnDigits = preg_replace('/\D/', '', $_POST['ssn']);
    if (strlen($ssnDigits) !== 9) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Please enter a valid 9-digit Social Security Number.']);
        exit;
    }
}

$allowedFields = [
    'first_name', 'last_name', 'email', 'phone', 'ssn', 'business_name',
    'business_type', 'years_in_business', 'monthly_revenue', 'funding_amount',
    'loan_type', 'funds_purpose', 'state', 'city', 'zip', 'ein',
    'source_page', 'message'
];

$data = [];
foreach ($allowedFields as $field) {
    if (isset($_POST[$field]) && $_POST[$field] !== '') {
        if ($field === 'email') {
            $data[$field] = $email;
        } elseif ($field === 'ssn') {
            $data[$field] = substr(preg_replace('/\D/', '', $_POST['ssn']), 0, 9);
        } else {
            $data[$field] = sanitize((string) $_POST[$field]);
        }
    }
}

$data['submitted_at'] = date('Y-m-d H:i:s T');
$data['ip_address'] = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$data['user_agent'] = sanitize($_SERVER['HTTP_USER_AGENT'] ?? 'unknown');
$data['referrer'] = sanitize($_SERVER['HTTP_REFERER'] ?? '');

$id = date('Y-m-d_H-i-s') . '_' . bin2hex(random_bytes(4));
$businessSlug = preg_replace('/[^a-z0-9]+/i', '-', strtolower($data['business_name']));
$businessSlug = trim(substr($businessSlug, 0, 40), '-');
$filename = $id . ($businessSlug ? '_' . $businessSlug : '') . '.json';
$filepath = $submissionsDir . '/' . $filename;

$json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

if (file_put_contents($filepath, $json, LOCK_EX) === false) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Unable to save your application. Please call us directly.']);
    exit;
}

// Append to master log for easy browsing
$logLine = date('Y-m-d H:i:s') . ' | ' . $data['first_name'] . ' ' . $data['last_name']
    . ' | ' . $data['business_name'] . ' | ' . ($data['funding_amount'] ?? 'N/A')
    . ' | ' . ($data['loan_type'] ?? 'General') . ' | ' . $filename . PHP_EOL;
file_put_contents($submissionsDir . '/_applications.log', $logLine, FILE_APPEND | LOCK_EX);

$acceptsJson = isset($_SERVER['HTTP_ACCEPT']) && str_contains($_SERVER['HTTP_ACCEPT'], 'application/json');
$isAjax = isset($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) === 'xmlhttprequest';

if ($isAjax || $acceptsJson) {
    echo json_encode(['success' => true, 'message' => 'Application received successfully.', 'id' => $id]);
    exit;
}

header('Location: thank-you.html');
exit;
