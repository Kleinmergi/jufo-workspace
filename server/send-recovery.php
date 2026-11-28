<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit(1);
}

$mail = json_decode(stream_get_contents(STDIN), true);
$to = $mail['to'] ?? '';
$from = $mail['from'] ?? '';
$link = $mail['link'] ?? '';

if (!filter_var($to, FILTER_VALIDATE_EMAIL) || !filter_var($from, FILTER_VALIDATE_EMAIL)
    || !is_string($link) || !str_starts_with($link, 'https://')
    || !filter_var($link, FILTER_VALIDATE_URL) || preg_match('/[\r\n]/', $link)) {
    exit(1);
}

$body = "Du hast ein neues Passwort fuer das JuFo-Administrationskonto angefordert.\r\n"
    . "Dieser Link ist 30 Minuten gueltig und funktioniert einmal:\r\n\r\n"
    . $link . "\r\n\r\n"
    . "Falls du das nicht warst, kannst du diese E-Mail ignorieren.\r\n";

$sent = mail($to, 'JuFo Workspace: Passwort zuruecksetzen',
    quoted_printable_encode($body), [
        'From' => $from,
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => 'quoted-printable',
    ]);
exit($sent ? 0 : 1);
