extends Node3D

# G81 Endless Drive — rural endless-road foundation.
# The detailed, properly licensed BMW G81 model will be attached to CarAnchor.

const SEGMENT_LENGTH: float = 90.0
const SEGMENT_COUNT: int = 12
const ROAD_WIDTH: float = 14.0

var winter: bool = true
var distance_m: float = 0.0
var speed: float = 0.0
var throttle: bool = false
var braking: bool = false
var steering: float = 0.0

var road_segments: Array[Node3D] = []
var car_anchor: Node3D
var camera: Camera3D
var speed_label: Label
var distance_label: Label
var season_button: Button

func _ready() -> void:
	_setup_world()
	_build_road()
	_setup_car_anchor()
	_setup_camera()
	_setup_ui()
	_apply_season()

func _setup_world() -> void:
	var env := WorldEnvironment.new()
	env.name = "WorldEnvironment"
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color(0.20, 0.42, 0.66)
	sky_material.sky_horizon_color = Color(0.72, 0.82, 0.88)
	sky.sky_material = sky_material
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color(0.72, 0.79, 0.86)
	environment.ambient_light_energy = 0.75
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.fog_enabled = true
	environment.fog_light_color = Color(0.68, 0.77, 0.82)
	environment.fog_density = 0.0018
	env.environment = environment
	add_child(env)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48.0, -28.0, 0.0)
	sun.light_energy = 1.35
	sun.shadow_enabled = true
	add_child(sun)

func _mat(color: Color, roughness: float = 0.9) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	return material

func _make_mesh_node(mesh: Mesh, material: Material, parent: Node3D, pos: Vector3) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.material_override = material
	instance.position = pos
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	parent.add_child(instance)
	return instance

func _build_road() -> void:
	for i in range(SEGMENT_COUNT):
		var segment := Node3D.new()
		segment.name = "RoadSegment_%02d" % i
		segment.position.z = -float(i) * SEGMENT_LENGTH
		add_child(segment)
		_build_segment(segment, i)
		road_segments.append(segment)

func _build_segment(parent: Node3D, seed_value: int) -> void:
	var asphalt := _mat(Color(0.105, 0.12, 0.13))
	var shoulder := _mat(Color(0.42, 0.45, 0.44))
	var white := _mat(Color(0.92, 0.90, 0.78))
	var rail_material := _mat(Color(0.48, 0.53, 0.56), 0.48)

	var road := BoxMesh.new()
	road.size = Vector3(ROAD_WIDTH, 0.22, SEGMENT_LENGTH)
	_make_mesh_node(road, asphalt, parent, Vector3(0.0, -0.12, 0.0))

	for side in [-1.0, 1.0]:
		var shoulder_mesh := BoxMesh.new()
		shoulder_mesh.size = Vector3(4.0, 0.16, SEGMENT_LENGTH)
		_make_mesh_node(shoulder_mesh, shoulder, parent, Vector3(side * 9.0, -0.17, 0.0))

		var rail := BoxMesh.new()
		rail.size = Vector3(0.18, 0.42, SEGMENT_LENGTH)
		_make_mesh_node(rail, rail_material, parent, Vector3(side * 6.72, 0.58, 0.0))

		for z in range(-40, 45, 10):
			var post := BoxMesh.new()
			post.size = Vector3(0.13, 0.85, 0.18)
			_make_mesh_node(post, rail_material, parent, Vector3(side * 6.72, 0.28, float(z)))

	for z in range(-42, 45, 12):
		var dash := BoxMesh.new()
		dash.size = Vector3(0.16, 0.025, 4.4)
		_make_mesh_node(dash, white, parent, Vector3(0.0, 0.005, float(z)))

	_make_ground_and_landscape(parent, seed_value)

func _make_ground_and_landscape(parent: Node3D, seed_value: int) -> void:
	var ground := PlaneMesh.new()
	ground.size = Vector2(220.0, SEGMENT_LENGTH)
	var ground_material := _mat(Color(0.79, 0.84, 0.86) if winter else Color(0.16, 0.29, 0.12))
	_make_mesh_node(ground, ground_material, parent, Vector3(0.0, -0.32, 0.0))

	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value * 9137 + 31

	for side in [-1.0, 1.0]:
		for n in range(10):
			var x: float = side * rng.randf_range(14.0, 34.0)
			var z: float = rng.randf_range(-SEGMENT_LENGTH * 0.48, SEGMENT_LENGTH * 0.48)
			_add_tree(parent, Vector3(x, 0.0, z), rng.randf_range(0.8, 1.5))

		for h in range(3):
			var hill := SphereMesh.new()
			hill.radius = rng.randf_range(12.0, 22.0)
			hill.height = hill.radius * 1.4
			var hill_color := Color(0.55, 0.64, 0.67) if winter else Color(0.24, 0.36, 0.22)
			var hill_material := _mat(hill_color)
			var hill_x: float = side * (43.0 + float(h) * 15.0)
			var hill_node := _make_mesh_node(hill, hill_material, parent, Vector3(hill_x, -1.0, rng.randf_range(-25.0, 25.0)))
			hill_node.scale = Vector3(1.7, 0.8, 2.2)

func _add_tree(parent: Node3D, pos: Vector3, scale_value: float) -> void:
	var trunk_mesh := CylinderMesh.new()
	trunk_mesh.top_radius = 0.12
	trunk_mesh.bottom_radius = 0.22
	trunk_mesh.height = 2.1
	var trunk := _make_mesh_node(trunk_mesh, _mat(Color(0.25, 0.20, 0.15)), parent, pos + Vector3(0.0, 1.0 * scale_value, 0.0))
	trunk.scale = Vector3.ONE * scale_value

	for layer in range(3):
		var crown := CylinderMesh.new()
		crown.top_radius = 0.0
		crown.bottom_radius = 1.35 - float(layer) * 0.23
		crown.height = 2.3
		var foliage_color := Color(0.66, 0.75, 0.77) if winter else Color(0.055, 0.19 + float(layer) * 0.025, 0.075)
		var foliage := _make_mesh_node(crown, _mat(foliage_color), parent, pos + Vector3(0.0, (2.1 + float(layer) * 0.78) * scale_value, 0.0))
		foliage.scale = Vector3.ONE * scale_value

func _setup_car_anchor() -> void:
	car_anchor = Node3D.new()
	car_anchor.name = "CarAnchor_IMPORT_DETAILED_BMW_G81_GLB_HERE"
	car_anchor.position = Vector3(0.0, 0.15, 2.5)
	add_child(car_anchor)

func _setup_camera() -> void:
	camera = Camera3D.new()
	camera.position = Vector3(0.0, 4.6, 10.5)
	camera.fov = 68.0
	add_child(camera)
	camera.look_at(Vector3(0.0, 1.2, -15.0), Vector3.UP)
	camera.current = true

func _setup_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer.add_child(root)

	speed_label = Label.new()
	speed_label.position = Vector2(24.0, 20.0)
	speed_label.add_theme_font_size_override("font_size", 32)
	speed_label.text = "0 км/ч"
	root.add_child(speed_label)

	distance_label = Label.new()
	distance_label.position = Vector2(26.0, 60.0)
	distance_label.text = "0.00 км"
	root.add_child(distance_label)

	season_button = Button.new()
	season_button.text = "❄ Зима"
	season_button.position = Vector2(24.0, 108.0)
	season_button.size = Vector2(150.0, 54.0)
	season_button.pressed.connect(_toggle_season)
	root.add_child(season_button)

	var gas_button := Button.new()
	gas_button.text = "ГАЗ"
	gas_button.anchor_left = 1.0
	gas_button.anchor_right = 1.0
	gas_button.anchor_top = 1.0
	gas_button.anchor_bottom = 1.0
	gas_button.offset_left = -150.0
	gas_button.offset_right = -24.0
	gas_button.offset_top = -105.0
	gas_button.offset_bottom = -24.0
	gas_button.button_down.connect(func() -> void: throttle = true)
	gas_button.button_up.connect(func() -> void: throttle = false)
	root.add_child(gas_button)

	var brake_button := Button.new()
	brake_button.text = "ТОРМОЗ"
	brake_button.anchor_left = 1.0
	brake_button.anchor_right = 1.0
	brake_button.anchor_top = 1.0
	brake_button.anchor_bottom = 1.0
	brake_button.offset_left = -290.0
	brake_button.offset_right = -164.0
	brake_button.offset_top = -105.0
	brake_button.offset_bottom = -24.0
	brake_button.button_down.connect(func() -> void: braking = true)
	brake_button.button_up.connect(func() -> void: braking = false)
	root.add_child(brake_button)

func _toggle_season() -> void:
	winter = not winter
	season_button.text = "❄ Зима" if winter else "☀ Лето"
	for segment in road_segments:
		_clear_segment(segment)
		_build_segment(segment, randi())
	_apply_season()

func _clear_segment(segment: Node3D) -> void:
	for child in segment.get_children():
		segment.remove_child(child)
		child.queue_free()

func _apply_season() -> void:
	var world_env := get_node_or_null("WorldEnvironment") as WorldEnvironment
	if world_env != null and world_env.environment != null:
		world_env.environment.fog_light_color = Color(0.68, 0.77, 0.82) if winter else Color(0.68, 0.82, 0.91)

func _physics_process(delta: float) -> void:
	var target_speed: float = 48.0 if throttle else 0.0
	if braking:
		target_speed = 0.0
	speed = move_toward(speed, target_speed, (18.0 if braking else 7.0) * delta)
	distance_m += speed * delta

	steering = Input.get_axis("ui_left", "ui_right")
	if Input.is_action_pressed("ui_up"):
		throttle = true
	elif Input.is_action_just_released("ui_up"):
		throttle = false

	for segment in road_segments:
		segment.position.z += speed * delta
		if segment.position.z > SEGMENT_LENGTH:
			segment.position.z -= SEGMENT_LENGTH * SEGMENT_COUNT
			_rebuild_recycled_segment(segment)

	car_anchor.position.x = move_toward(car_anchor.position.x, steering * 3.8, delta * 5.0)
	car_anchor.rotation.y = -steering * 0.12
	speed_label.text = "%d км/ч" % int(speed * 3.6)
	distance_label.text = "%.2f км" % (distance_m / 1000.0)

func _rebuild_recycled_segment(segment: Node3D) -> void:
	_clear_segment(segment)
	_build_segment(segment, randi())
