import { describe, it, expect } from 'vitest';
import { SceneParser } from '../../src/godot/scene-parser.js';

describe('SceneParser', () => {
  const parser = new SceneParser();

  it('extracts root node and external resources', () => {
    const content = `
[ext_resource path="res://scripts/player.gd" type="Script" id="1"]
[ext_resource path="res://scenes/other.tscn" type="PackedScene" id="2"]
[node name="Root" type="Node2D"]
[node name="Child" type="Sprite2D" parent="."]
    `.trim();

    const info = parser.parseContent(content, 'scenes/world.tscn');

    expect(info.rootNode.name).toBe('Root');
    expect(info.rootNode.type).toBe('Node2D');
    expect(info.externalResources.length).toBe(2);
    expect(info.nodes.length).toBe(2);
  });
});
