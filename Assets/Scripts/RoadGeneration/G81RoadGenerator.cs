using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Seeded, continuous countryside road generator.
/// Keeps a bounded number of road meshes alive and reuses retired segment objects.
/// Attach to the same runtime root as G81World.
/// </summary>
[DisallowMultipleComponent]
public sealed class G81RoadGenerator : MonoBehaviour
{
    [Header("Route")]
    [SerializeField] private int seed = 81081;
    [SerializeField, Min(24f)] private float segmentLength = 54f;
    [SerializeField, Range(8, 32)] private int subdivisions = 18;
    [SerializeField, Min(3)] private int segmentsAhead = 12;
    [SerializeField, Min(1)] private int segmentsBehind = 2;
    [SerializeField, Min(5f)] private float roadWidth = 9.5f;
    [SerializeField, Min(0f)] private float shoulderWidth = 1.4f;

    [Header("Shape")]
    [SerializeField, Range(0.02f, 0.45f)] private float maxTurnPerSegment = 0.24f;
    [SerializeField, Range(0f, 0.12f)] private float maxGrade = 0.055f;

    private readonly Queue<RoadChunk> active = new Queue<RoadChunk>();
    private readonly Stack<RoadChunk> pool = new Stack<RoadChunk>();
    private System.Random random;
    private Transform player;
    private Vector3 cursor;
    private float heading;
    private float grade;
    private Material asphalt;
    private Material verge;
    private int generatedCount;

    private sealed class RoadChunk
    {
        public GameObject gameObject;
        public Mesh mesh;
        public MeshCollider collider;
        public Vector3 end;
        public Vector3 forward;
        public Vector3[] centerline;
    }

    private void Start()
    {
        random = new System.Random(seed);
        var world = FindFirstObjectByType<G81World>();
        if (world != null) player = world.VehicleTransform;

        asphalt = CreateMaterial("G81 Road Asphalt", new Color(0.105f, 0.115f, 0.125f));
        verge = CreateMaterial("G81 Road Shoulder", new Color(0.30f, 0.31f, 0.27f));

        cursor = new Vector3(0f, 0f, -12f);
        for (int i = 0; i < segmentsAhead; i++)
            BuildNextChunk();
    }

    private void Update()
    {
        if (player == null)
        {
            var world = FindFirstObjectByType<G81World>();
            if (world != null) player = world.VehicleTransform;
            if (player == null) return;
        }

        RetirePassedChunks();
        while (active.Count < segmentsAhead)
            BuildNextChunk();
    }

    private void RetirePassedChunks()
    {
        while (active.Count > segmentsBehind)
        {
            RoadChunk first = active.Peek();
            float passed = Vector3.Dot(player.position - first.end, first.forward);
            if (passed < segmentLength * 0.75f) break;

            active.Dequeue();
            first.gameObject.SetActive(false);
            pool.Push(first);
        }
    }

    public bool TryGetRoadFrame(Vector3 position, out Vector3 center, out Vector3 forward)
    {
        center = Vector3.zero;
        forward = Vector3.forward;
        float bestDistance = float.MaxValue;
        bool found = false;

        foreach (RoadChunk chunk in active)
        {
            if (chunk.centerline == null || chunk.centerline.Length < 2) continue;
            for (int i = 0; i < chunk.centerline.Length - 1; i++)
            {
                Vector3 a = chunk.centerline[i];
                Vector3 b = chunk.centerline[i + 1];
                Vector3 segment = b - a;
                Vector3 flatSegment = new Vector3(segment.x, 0f, segment.z);
                Vector3 flatOffset = new Vector3(position.x - a.x, 0f, position.z - a.z);
                float denominator = flatSegment.sqrMagnitude;
                float t = denominator > 0.0001f
                    ? Mathf.Clamp01(Vector3.Dot(flatOffset, flatSegment) / denominator)
                    : 0f;
                Vector3 candidate = Vector3.Lerp(a, b, t);
                float distance = (new Vector2(position.x - candidate.x,
                    position.z - candidate.z)).sqrMagnitude;
                if (distance >= bestDistance) continue;

                bestDistance = distance;
                center = candidate;
                forward = flatSegment.sqrMagnitude > 0.001f
                    ? flatSegment.normalized : chunk.forward;
                found = true;
            }
        }
        return found;
    }

    private void BuildNextChunk()
    {
        RoadChunk chunk = pool.Count > 0 ? pool.Pop() : CreateChunkObject();
        Vector3 start = cursor;
        float startHeading = heading;
        float startGrade = grade;

        float targetTurn = RandomRange(-maxTurnPerSegment, maxTurnPerSegment);
        float targetGrade = RandomRange(-maxGrade, maxGrade);
        var vertices = new List<Vector3>((subdivisions + 1) * 4);
        var centerline = new Vector3[subdivisions + 1];
        var shoulderTriangles = new List<int>(subdivisions * 12);
        var roadTriangles = new List<int>(subdivisions * 6);

        Vector3 point = start;
        float yaw = startHeading;
        for (int i = 0; i <= subdivisions; i++)
        {
            float t = i / (float)subdivisions;
            centerline[i] = point;
            float smooth = t * t * (3f - 2f * t);
            float localGrade = Mathf.Lerp(startGrade, targetGrade, smooth);
            yaw = Mathf.Lerp(startHeading, startHeading + targetTurn, smooth);
            float left = roadWidth * 0.5f;
            float outer = left + shoulderWidth;

            Vector3 rightVector = new Vector3(Mathf.Cos(yaw), 0f, -Mathf.Sin(yaw));
            vertices.Add(point - rightVector * outer);
            vertices.Add(point - rightVector * left);
            vertices.Add(point + rightVector * left);
            vertices.Add(point + rightVector * outer);

            if (i < subdivisions)
            {
                int a = i * 4;
                AddQuad(shoulderTriangles, a, a + 1, a + 4, a + 5);
                AddQuad(roadTriangles, a + 1, a + 2, a + 5, a + 6);
                AddQuad(shoulderTriangles, a + 2, a + 3, a + 6, a + 7);
            }

            float step = segmentLength / subdivisions;
            if (i < subdivisions)
                point += new Vector3(Mathf.Sin(yaw) * step,
                    localGrade * step, Mathf.Cos(yaw) * step);
        }

        Mesh mesh = chunk.mesh;
        mesh.Clear();
        mesh.SetVertices(vertices);
        mesh.subMeshCount = 2;
        mesh.SetTriangles(roadTriangles, 0);
        var combinedShoulders = new List<int>(shoulderTriangles);
        mesh.SetTriangles(combinedShoulders, 1);
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();

        chunk.collider.sharedMesh = null;
        chunk.collider.sharedMesh = mesh;
        chunk.end = point;
        chunk.centerline = centerline;
        chunk.forward = new Vector3(Mathf.Sin(yaw), 0f, Mathf.Cos(yaw)).normalized;
        chunk.gameObject.SetActive(true);
        active.Enqueue(chunk);

        cursor = point;
        heading = yaw;
        grade = targetGrade;
        generatedCount++;
    }

    private RoadChunk CreateChunkObject()
    {
        var go = new GameObject("Pooled Road Segment");
        go.transform.SetParent(transform, false);
        var filter = go.AddComponent<MeshFilter>();
        var renderer = go.AddComponent<MeshRenderer>();
        var collider = go.AddComponent<MeshCollider>();
        var mesh = new Mesh { name = "Procedural Road Mesh" };
        mesh.MarkDynamic();
        filter.sharedMesh = mesh;
        renderer.sharedMaterials = new[] { asphalt, verge };
        collider.sharedMesh = mesh;
        return new RoadChunk { gameObject = go, mesh = mesh, collider = collider };
    }

    private static void AddQuad(List<int> triangles, int a, int b, int c, int d)
    {
        triangles.Add(a); triangles.Add(c); triangles.Add(b);
        triangles.Add(b); triangles.Add(c); triangles.Add(d);
    }

    private float RandomRange(float min, float max)
    {
        return min + (float)random.NextDouble() * (max - min);
    }

    private static Material CreateMaterial(string materialName, Color color)
    {
        Shader shader = UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline != null
            ? Shader.Find("Universal Render Pipeline/Lit")
            : Shader.Find("Standard");
        if (shader == null) shader = Shader.Find("Standard");
        var material = new Material(shader) { name = materialName, color = color };
        return material;
    }

    private void OnDestroy()
    {
        if (asphalt != null) Destroy(asphalt);
        if (verge != null) Destroy(verge);
        foreach (var chunk in active)
        {
            if (chunk.mesh != null) Destroy(chunk.mesh);
        }
        foreach (var chunk in pool)
        {
            if (chunk.mesh != null) Destroy(chunk.mesh);
        }
    }
}
