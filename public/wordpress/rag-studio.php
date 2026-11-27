<?php
/**
 * Plugin Name: Askavell Widget
 * Description: Adds a published Askavell widget using the [rag_studio_widget] shortcode.
 * Version: 0.1.0
 */
if (!defined('ABSPATH')) { exit; }

function rag_studio_widget_shortcode($attributes) {
    $values = shortcode_atts(array('origin' => '', 'id' => '', 'position' => 'right'), $attributes, 'rag_studio_widget');
    $site = wp_parse_url($values['origin']);
    if (!is_array($site) || empty($site['host']) || !in_array($site['scheme'] ?? '', array('https', 'http'), true)
        || isset($site['user']) || isset($site['pass']) || isset($site['query']) || isset($site['fragment'])
        || (isset($site['path']) && $site['path'] !== '/') || !preg_match('/^[0-9a-f-]{36}$/i', $values['id'])) {
        return '';
    }
    if ($site['scheme'] !== 'https' && !in_array($site['host'], array('localhost', '127.0.0.1', '[::1]'), true)) {
        return '';
    }
    $platform = rtrim($values['origin'], '/');
    $position = $values['position'] === 'left' ? 'left' : 'right';
    return '<script defer src="' . esc_url($platform . '/widget.js') . '" data-rag-widget="' .
        esc_attr($values['id']) . '" data-position="' . esc_attr($position) . '"></script>';
}
add_shortcode('rag_studio_widget', 'rag_studio_widget_shortcode');
