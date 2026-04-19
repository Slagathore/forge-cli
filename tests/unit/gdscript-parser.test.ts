import { describe, it, expect } from 'vitest';
import { GDScriptParser } from '../../src/godot/parser.js';

describe('GDScriptParser', () => {
  const parser = new GDScriptParser();

  it('extracts class_name and extends', () => {
    const content = `extends Node\nclass_name Player`;
    const info = parser.parseContent(content, 'scripts/player.gd');

    expect(info.className).toBe('Player');
    expect(info.extends).toBe('Node');
  });

  it('extracts signals, functions, exports, constants, and dependencies', () => {
    const content = `
extends CharacterBody2D
class_name Player

signal died
signal hit(amount)

@export var speed: float = 200.0
@export
var health := 100

const MAX_SPEED := 250

func _ready() -> void:
    pass

func move(dir: Vector2) -> void:
    pass

var data = preload("res://scripts/data.gd")
var config = load("res://data/config.tres")
    `.trim();

    const info = parser.parseContent(content, 'scripts/player.gd');

    expect(info.signals.length).toBe(2);
    expect(info.functions.length).toBe(2);
    expect(info.exportedVars.length).toBe(2);
    expect(info.constants.length).toBe(1);
    expect(info.dependencies.length).toBe(2);
  });
});
