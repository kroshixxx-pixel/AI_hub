using UnityEngine;

public static class G81Bootstrap
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    private static void CreatePrototype()
    {
        if (Object.FindFirstObjectByType<G81World>() != null) return;
        var root = new GameObject("G81 World");
        root.AddComponent<G81World>();
        root.AddComponent<G81RoadGenerator>();
    }
}
