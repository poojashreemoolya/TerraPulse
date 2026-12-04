
import requests


OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"


def get_current_weather(latitude, longitude):
    """
    Fetch current weather conditions for a given location.
    """

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": [
            "temperature_2m",
            "relative_humidity_2m",
            "apparent_temperature",
            "precipitation",
            "rain",
            "weather_code",
            "wind_speed_10m",
            "wind_direction_10m"
        ],
        "timezone": "auto"
    }

    try:
        response = requests.get(
            OPEN_METEO_URL,
            params=params,
            timeout=15
        )

        response.raise_for_status()

        data = response.json()

        return {
            "success": True,
            "location": {
                "latitude": data["latitude"],
                "longitude": data["longitude"],
                "timezone": data["timezone"]
            },
            "current_weather": data["current"],
            "units": data["current_units"]
        }

    except requests.RequestException as error:
        return {
            "success": False,
            "error": str(error)
        }

    except (KeyError, ValueError) as error:
        return {
            "success": False,
            "error": f"Invalid weather response: {error}"
        }
