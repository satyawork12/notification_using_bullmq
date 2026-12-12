CREATE TABLE IF NOT EXISTS `notifications` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `recipient` VARCHAR(255) NOT NULL,
  `message` TEXT NOT NULL,
  `primary_channel` ENUM('EMAIL', 'SMS') NOT NULL,
  `fallback_channel` ENUM('EMAIL', 'SMS') NULL,
  `status` ENUM('SCHEDULED', 'PROCESSING', 'DELIVERED', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  `scheduled_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `notifications_status_scheduled_at_idx` (`status`, `scheduled_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `delivery_attempts` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `notification_id` INT NOT NULL,
  `channel` ENUM('EMAIL', 'SMS') NOT NULL,
  `attempt_number` INT NOT NULL,
  `status` ENUM('SUCCESS', 'FAILED') NOT NULL,
  `latency_ms` INT NOT NULL,
  `error_message` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `delivery_attempts_notification_id_idx` (`notification_id`),
  CONSTRAINT `delivery_attempts_notification_id_fkey`
    FOREIGN KEY (`notification_id`) REFERENCES `notifications` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
