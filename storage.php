<?php
declare(strict_types=1);

function database(): ?PDO {
    $url = getenv('DATABASE_URL');
    if (!$url) {
        if (getenv('BOLO_HOSTED')) fail(503);
        return null;
    }
    $parts = parse_url($url);
    if (!isset($parts['host'], $parts['user'], $parts['pass'], $parts['path'])) fail(503);
    $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=prefer',
        $parts['host'], $parts['port'] ?? 5432, ltrim($parts['path'],'/'));
    $db = new PDO($dsn,rawurldecode($parts['user']),rawurldecode($parts['pass']),
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('CREATE TABLE IF NOT EXISTS bolo_records (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    return $db;
}

// Lock a single account or task list through the read-modify-write operation.
final class BoloRecord {
    private $lock;
    private bool $reading=false;
    public function __destruct() {
        if ($this->reading && $this->db->inTransaction()) $this->db->rollBack();
    }
    public function __construct(private ?PDO $db, private string $file) {
        if ($db) {
            $db->beginTransaction();
            $this->reading=true;
            $db->prepare('SELECT pg_advisory_xact_lock(hashtext(?))')->execute([basename($file)]);
        } else {
            $this->lock = fopen("$file.lock",'c');
            if (!$this->lock || !flock($this->lock,LOCK_EX)) fail(500);
        }
    }
    public function read(): ?array {
        if ($this->db) {
            $statement = $this->db->prepare('SELECT content FROM bolo_records WHERE id=?');
            $statement->execute([basename($this->file)]);
            $json = $statement->fetchColumn();
        } else {
            $json = is_file($this->file) ? file_get_contents($this->file) : false;
        }
        return $json===false ? null : json_decode($json,true,512,JSON_THROW_ON_ERROR);
    }
    public function write(string $json): void {
        if ($this->db) {
            $this->db->prepare('INSERT INTO bolo_records(id,content) VALUES (?,?)
                ON CONFLICT (id) DO UPDATE SET content=EXCLUDED.content')
                ->execute([basename($this->file),$json]);
            $this->db->commit();
            $this->reading=false;
        } else {
            $tmp = $this->file.'.tmp';
            if (file_put_contents($tmp,$json)!==strlen($json) || !rename($tmp,$this->file)) fail(500);
        }
    }
}
