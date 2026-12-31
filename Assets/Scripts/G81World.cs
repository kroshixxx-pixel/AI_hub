using UnityEngine;

public class G81World : MonoBehaviour
{
    [Header("Prototype vehicle")]
    [SerializeField] private float cruiseSpeed = 24f;
    [SerializeField] private float steeringSpeed = 7f;
    [SerializeField] private float roadWidth = 9.5f;

    private Transform player;
    private Camera gameCamera;
    private G81RoadGenerator roadGenerator;

    public Transform VehicleTransform => player;

    private void Start()
    {
        Application.targetFrameRate = 60;
        QualitySettings.vSyncCount = 0;
        CreateLighting();
        CreatePlayerPlaceholder();
        roadGenerator = GetComponent<G81RoadGenerator>();
        if (roadGenerator == null) roadGenerator = gameObject.AddComponent<G81RoadGenerator>();
        CreateCamera();
        CreateHud();
    }

    private void Update()
    {
        if (player == null) return;

        float speed = Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow)
            ? cruiseSpeed : cruiseSpeed * 0.5f;
        float steer = Input.GetAxisRaw("Horizontal");

        if (roadGenerator != null &&
            roadGenerator.TryGetRoadFrame(player.position, out Vector3 roadCenter, out Vector3 roadForward))
        {
            Vector3 roadRight = Vector3.Cross(Vector3.up, roadForward).normalized;
            float lateralOffset = Vector3.Dot(player.position - roadCenter, roadRight);
            lateralOffset = Mathf.Clamp(lateralOffset + steer * steeringSpeed * Time.deltaTime,
                -roadWidth * 0.5f + 1.1f, roadWidth * 0.5f - 1.1f);

            player.position = roadCenter + roadRight * lateralOffset;
            player.position += Vector3.up * 0.65f;
            player.position += roadForward * (speed * Time.deltaTime);
            player.rotation = Quaternion.LookRotation(roadForward, Vector3.up);
        }
        else
        {
            player.Translate(Vector3.forward * speed * Time.deltaTime, Space.World);
        }

        if (gameCamera != null)
        {
            Vector3 forward = player.forward;
            Vector3 target = player.position - forward * 8f + Vector3.up * 4.2f;
            gameCamera.transform.position = Vector3.Lerp(gameCamera.transform.position,
                target, 5f * Time.deltaTime);
            gameCamera.transform.LookAt(player.position + forward * 7f + Vector3.up);
        }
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
        RenderSettings.fog = true;
        RenderSettings.fogColor = new Color(.60f, .68f, .72f);
        RenderSettings.fogMode = FogMode.Linear;
        RenderSettings.fogStartDistance = 90f;
        RenderSettings.fogEndDistance = 420f;
    }

    private void CreatePlayerPlaceholder()
    {
        player = new GameObject("G81 Vehicle Placeholder").transform;
        player.position = new Vector3(0f, .65f, 8f);
        var body = GameObject.CreatePrimitive(PrimitiveType.Cube);
        body.name = "Temporary vehicle body - replace with licensed G81 model";
        body.transform.SetParent(player, false);
        body.transform.localScale = new Vector3(2f, .75f, 4.4f);
        body.transform.localPosition = new Vector3(0f, .25f, 0f);
        Shader shader = UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline != null
            ? Shader.Find("Universal Render Pipeline/Lit")
            : Shader.Find("Standard");
        if (shader == null) shader = Shader.Find("Standard");
        var material = new Material(shader)
        {
            name = "Temporary Isle of Man Green",
            color = new Color(.02f, .24f, .13f)
        };
        body.GetComponent<Renderer>().material = material;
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
        label.text = "G81 ENDLESS DRIVE  |  ROAD FOUNDATION";
        label.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        label.fontSize = 24;
        label.color = Color.white;
        var rect = label.rectTransform;
        rect.anchorMin = new Vector2(0f, 1f);
        rect.anchorMax = new Vector2(0f, 1f);
        rect.pivot = new Vector2(0f, 1f);
        rect.anchoredPosition = new Vector2(24f, -24f);
        rect.sizeDelta = new Vector2(700f, 42f);
    }
}
