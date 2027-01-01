using UnityEngine;

public class G81World : MonoBehaviour
{
    [Header("Prototype")]
    [SerializeField] private int segmentCount = 12;
    [SerializeField] private float segmentLength = 45f;
    [SerializeField] private float roadWidth = 10f;

    private Transform player;
    private Transform roadRoot;
    private Transform sceneryRoot;
    private Camera gameCamera;
    private float nextSegmentZ;

    private void Start()
    {
        Application.targetFrameRate = 60;
        QualitySettings.vSyncCount = 0;
        CreateLighting();
        CreateRoots();
        CreatePlayer();
        for (int i = 0; i < segmentCount; i++) CreateSegment(i * segmentLength);
        CreateCamera();
        CreateHud();
    }

    private void Update()
    {
        if (player == null) return;
        float speed = Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow) ? 24f : 12f;
        float steer = Input.GetAxisRaw("Horizontal");
        player.Translate(new Vector3(steer * 8f * Time.deltaTime, 0f, speed * Time.deltaTime), Space.World);
        player.position = new Vector3(Mathf.Clamp(player.position.x, -roadWidth * .38f, roadWidth * .38f), player.position.y, player.position.z);

        if (player.position.z + segmentLength * 5f > nextSegmentZ)
            CreateSegment(nextSegmentZ);

        if (gameCamera != null)
        {
            Vector3 target = player.position + new Vector3(0f, 4.2f, -8f);
            gameCamera.transform.position = Vector3.Lerp(gameCamera.transform.position, target, 5f * Time.deltaTime);
            gameCamera.transform.LookAt(player.position + Vector3.forward * 7f);
        }
    }

    private void CreateRoots()
    {
        roadRoot = new GameObject("Procedural Road").transform;
        sceneryRoot = new GameObject("Countryside").transform;
    }

    private void CreateLighting()
    {
        var lightObject = new GameObject("Sun");
        var light = lightObject.AddComponent<Light>();
        light.type = LightType.Directional;
        light.intensity = 1.15f;
        lightObject.transform.rotation = Quaternion.Euler(48f, -32f, 0f);
        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
        RenderSettings.ambientLight = new Color(.55f, .58f, .62f);
        CreateMaterial("Grass", new Color(.20f, .34f, .16f));
    }

    private void CreatePlayer()
    {
        player = new GameObject("G81 Player Vehicle").transform;
        player.position = new Vector3(0f, .65f, 8f);

        // FBX location: Assets/Resources/Vehicles/FINAL_MODEL_Hellcat15.fbx
        // Textures are stored under Assets/Resources/Vehicles/Textures/.
        GameObject vehicleAsset = Resources.Load<GameObject>("Vehicles/FINAL_MODEL_Hellcat15");
        if (vehicleAsset != null)
        {
            var model = Instantiate(vehicleAsset, player);
            model.name = "Dodge Challenger SRT Hellcat 2015";
            FitVehicleModel(model.transform);

            int rendererCount = model.GetComponentsInChildren<Renderer>(true).Length;
            Debug.Log("Hellcat FBX loaded. Renderer count: " + rendererCount +
                      ". Check the Unity Console for any missing-material warnings.");
            return;
        }

        CreateTemporaryVehiclePlaceholder();
        Debug.LogWarning("Hellcat FBX not found. Expected Assets/Resources/Vehicles/FINAL_MODEL_Hellcat15.fbx.");
    }

    private void FitVehicleModel(Transform modelRoot)
    {
        var renderers = modelRoot.GetComponentsInChildren<Renderer>();
        if (renderers.Length == 0) return;

        Bounds bounds = renderers[0].bounds;
        for (int i = 1; i < renderers.Length; i++)
            bounds.Encapsulate(renderers[i].bounds);

        // Standardize the longest horizontal dimension as the car's length (Z axis).
        if (bounds.size.x > bounds.size.z)
        {
            modelRoot.Rotate(0f, 90f, 0f, Space.Self);
            bounds = CalculateBounds(modelRoot);
        }

        // Bring the imported asset close to real-world G81 dimensions.
        float currentLength = Mathf.Max(bounds.size.z, 0.01f);
        float uniformScale = 4.75f / currentLength;
        modelRoot.localScale *= uniformScale;
        bounds = CalculateBounds(modelRoot);

        // Center the car on the player anchor and place its wheels on ground level.
        Vector3 correction = new Vector3(-bounds.center.x, -bounds.min.y, -bounds.center.z);
        modelRoot.position += correction;
    }

    private Bounds CalculateBounds(Transform root)
    {
        var renderers = root.GetComponentsInChildren<Renderer>();
        Bounds bounds = renderers[0].bounds;
        for (int i = 1; i < renderers.Length; i++)
            bounds.Encapsulate(renderers[i].bounds);
        return bounds;
    }

    private void CreateTemporaryVehiclePlaceholder()
    {
        var body = GameObject.CreatePrimitive(PrimitiveType.Cube);
        body.name = "Temporary vehicle body - replace with licensed G81 model";
        body.transform.SetParent(player, false);
        body.transform.localScale = new Vector3(2f, .75f, 4.4f);
        body.transform.localPosition = new Vector3(0f, .25f, 0f);
        body.GetComponent<Renderer>().material = CreateMaterial("Isle of Man Green", new Color(.02f, .24f, .13f));
    }

    private void CreateSegment(float z)
    {
        float bend = Mathf.Sin(z * .0017f) * 5f;
        var road = GameObject.CreatePrimitive(PrimitiveType.Cube);
        road.name = "Road Segment";
        road.transform.SetParent(roadRoot, false);
        road.transform.position = new Vector3(bend, -.08f, z + segmentLength * .5f);
        road.transform.localScale = new Vector3(roadWidth, .16f, segmentLength + .2f);
        road.GetComponent<Renderer>().material = CreateMaterial("Asphalt", new Color(.13f, .14f, .15f));

        for (int side = -1; side <= 1; side += 2)
        {
            var verge = GameObject.CreatePrimitive(PrimitiveType.Cube);
            verge.transform.SetParent(sceneryRoot, false);
            verge.transform.position = new Vector3(bend + side * (roadWidth * .5f + 1.5f), -.12f, z + segmentLength * .5f);
            verge.transform.localScale = new Vector3(3f, .12f, segmentLength);
            verge.GetComponent<Renderer>().material = CreateMaterial("Verge", new Color(.22f, .31f, .17f));

            if (Mathf.Abs(z % 90f) < .1f)
            {
                var tree = GameObject.CreatePrimitive(PrimitiveType.Capsule);
                tree.name = "Countryside tree";
                tree.transform.SetParent(sceneryRoot, false);
                tree.transform.position = new Vector3(bend + side * (roadWidth + 5f), 2.4f, z + 15f);
                tree.transform.localScale = new Vector3(2.2f, 3.2f, 2.2f);
                tree.GetComponent<Renderer>().material = CreateMaterial("Tree", new Color(.12f, .25f, .11f));
            }
        }
        nextSegmentZ = z + segmentLength;
    }

    private void CreateCamera()
    {
        var cameraObject = new GameObject("Chase Camera");
        gameCamera = cameraObject.AddComponent<Camera>();
        gameCamera.fieldOfView = 65f;
        cameraObject.transform.position = player.position + new Vector3(0f, 4.2f, -8f);
        cameraObject.transform.LookAt(player.position + Vector3.forward * 7f);
        cameraObject.AddComponent<AudioListener>();
    }

    private void CreateHud()
    {
        var canvasObject = new GameObject("Prototype HUD");
        var canvas = canvasObject.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        canvasObject.AddComponent<UnityEngine.UI.CanvasScaler>();
        canvasObject.AddComponent<UnityEngine.UI.GraphicRaycaster>();
        var labelObject = new GameObject("Prototype Label");
        labelObject.transform.SetParent(canvas.transform, false);
        var label = labelObject.AddComponent<UnityEngine.UI.Text>();
        label.text = "G81 ENDLESS DRIVE  |  PROTOTYPE";
        label.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        label.fontSize = 24;
        label.color = Color.white;
        var rect = label.rectTransform;
        rect.anchorMin = new Vector2(0f, 1f);
        rect.anchorMax = new Vector2(0f, 1f);
        rect.pivot = new Vector2(0f, 1f);
        rect.anchoredPosition = new Vector2(24f, -24f);
        rect.sizeDelta = new Vector2(650f, 42f);
    }

    private Material CreateMaterial(string materialName, Color color)
    {
        var material = new Material(Shader.Find("Standard"));
        material.name = materialName;
        material.color = color;
        return material;
    }
}
