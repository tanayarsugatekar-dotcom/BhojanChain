"""Road-distance matrix and geometry helpers for NGO pickup route planning."""
import asyncio
import json
from urllib.error import URLError
from urllib.request import Request, urlopen


OSRM_BASE = "https://router.project-osrm.org"
TIMEOUT_SECONDS = 8


class RoutingUnavailable(RuntimeError):
    pass


class NoRoadRoute(RuntimeError):
    pass


class OptimizerUnavailable(RuntimeError):
    pass


class RouteOptimizationError(RuntimeError):
    pass


def _coordinates(points):
    return ";".join(f"{float(point['lng']):.6f},{float(point['lat']):.6f}" for point in points)


def _request_json(url):
    request = Request(url, headers={"Accept": "application/json", "User-Agent": "BhojanChain/1.0"})
    try:
        with urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            return json.loads(response.read(2_000_000))
    except (OSError, URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise RoutingUnavailable("The public road-routing service is unavailable. Try again later.") from exc


def _fetch_distance_matrix(points):
    url = f"{OSRM_BASE}/table/v1/driving/{_coordinates(points)}?annotations=distance"
    response = _request_json(url)
    if not isinstance(response, dict) or response.get("code") != "Ok":
        raise NoRoadRoute("The routing service could not connect all selected locations by road.")
    matrix = response.get("distances")
    count = len(points)
    if (
        not isinstance(matrix, list)
        or len(matrix) != count
        or any(not isinstance(row, list) or len(row) != count for row in matrix)
        or any(value is None or not isinstance(value, (int, float)) or value < 0 for row in matrix for value in row)
    ):
        raise NoRoadRoute("The routing service returned an incomplete road-distance matrix.")
    return [[int(round(value)) for value in row] for row in matrix]


async def road_distance_matrix(points):
    return await asyncio.to_thread(_fetch_distance_matrix, points)


def optimize_order(distance_matrix, start_index):
    try:
        from ortools.constraint_solver import pywrapcp, routing_enums_pb2
    except ImportError as exc:
        raise OptimizerUnavailable(
            "Google OR-Tools is unavailable. Install the project requirements to enable route optimization."
        ) from exc

    count = len(distance_matrix)
    if count < 2 or not 0 <= start_index < count:
        raise RouteOptimizationError("At least one pickup and one valid destination are required.")
    if any(len(row) != count for row in distance_matrix):
        raise RouteOptimizationError("The road-distance matrix is not square.")

    manager = pywrapcp.RoutingIndexManager(count, 1, [start_index], [start_index])
    routing = pywrapcp.RoutingModel(manager)

    def distance(from_index, to_index):
        source = manager.IndexToNode(from_index)
        target = manager.IndexToNode(to_index)
        return distance_matrix[source][target]

    callback_index = routing.RegisterTransitCallback(distance)
    routing.SetArcCostEvaluatorOfAllVehicles(callback_index)
    parameters = pywrapcp.DefaultRoutingSearchParameters()
    parameters.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    parameters.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    parameters.time_limit.seconds = 2
    solution = routing.SolveWithParameters(parameters)
    if solution is None:
        raise RouteOptimizationError("OR-Tools could not find a route for these locations.")

    order = []
    index = routing.Start(0)
    while not routing.IsEnd(index):
        node = manager.IndexToNode(index)
        if node != start_index:
            order.append(node)
        index = solution.Value(routing.NextVar(index))
    if len(order) != count - 1 or len(set(order)) != count - 1:
        raise RouteOptimizationError("OR-Tools returned an incomplete pickup order.")
    full_order = [start_index, *order, start_index]
    distance_meters = sum(
        distance_matrix[full_order[i]][full_order[i + 1]]
        for i in range(len(full_order) - 1)
    )
    return full_order, distance_meters


def _fetch_route(points):
    url = (
        f"{OSRM_BASE}/route/v1/driving/{_coordinates(points)}"
        "?overview=full&geometries=geojson&steps=false"
    )
    response = _request_json(url)
    routes = response.get("routes") if isinstance(response, dict) and response.get("code") == "Ok" else None
    route = routes[0] if isinstance(routes, list) and routes else None
    geometry = route.get("geometry") if isinstance(route, dict) else None
    if (
        not isinstance(geometry, dict)
        or geometry.get("type") != "LineString"
        or not isinstance(geometry.get("coordinates"), list)
        or len(geometry["coordinates"]) < 2
    ):
        raise NoRoadRoute("The routing service did not return a drawable road route.")
    distance = route.get("distance")
    duration = route.get("duration")
    if not isinstance(distance, (int, float)) or distance < 0:
        raise NoRoadRoute("The routing service did not return a valid road distance.")
    return {
        "geometry": geometry,
        "distance_meters": distance,
        "duration_seconds": duration if isinstance(duration, (int, float)) and duration >= 0 else None,
    }


async def road_route(points):
    return await asyncio.to_thread(_fetch_route, points)
