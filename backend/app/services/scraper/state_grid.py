"""US state city grid for statewide business discovery."""

from __future__ import annotations

# state code -> [(city, lat, lon), ...]
STATE_CITY_GRID: dict[str, list[tuple[str, float, float]]] = {
    "AK": [("Anchorage", 61.22, -149.9), ("Fairbanks", 64.84, -147.72), ("Juneau", 58.3, -134.42)],
    "AL": [("Birmingham", 33.52, -86.8), ("Montgomery", 32.37, -86.3), ("Mobile", 30.69, -88.04), ("Huntsville", 34.73, -86.59), ("Tuscaloosa", 33.21, -87.57)],
    "AR": [("Little Rock", 34.75, -92.29), ("Fort Smith", 35.39, -94.4), ("Fayetteville", 36.06, -94.16), ("Springdale", 36.19, -94.13), ("Jonesboro", 35.84, -90.7)],
    "AZ": [("Phoenix", 33.45, -112.07), ("Tucson", 32.22, -110.93), ("Mesa", 33.42, -111.83), ("Scottsdale", 33.49, -111.93), ("Chandler", 33.31, -111.84), ("Gilbert", 33.35, -111.79), ("Glendale", 33.54, -112.19), ("Tempe", 33.43, -111.94)],
    "CA": [("Los Angeles", 34.05, -118.24), ("San Diego", 32.72, -117.16), ("San Jose", 37.34, -121.89), ("San Francisco", 37.77, -122.42), ("Fresno", 36.74, -119.79), ("Sacramento", 38.58, -121.49), ("Oakland", 37.8, -122.27), ("Bakersfield", 35.37, -119.02), ("Anaheim", 33.84, -117.91), ("Riverside", 33.98, -117.38), ("Stockton", 37.96, -121.29), ("Irvine", 33.68, -117.83)],
    "CO": [("Denver", 39.74, -104.99), ("Colorado Springs", 38.83, -104.82), ("Aurora", 39.73, -104.83), ("Fort Collins", 40.59, -105.08), ("Lakewood", 39.7, -105.12), ("Boulder", 40.01, -105.27)],
    "CT": [("Bridgeport", 41.19, -73.2), ("New Haven", 41.31, -72.92), ("Hartford", 41.76, -72.68), ("Stamford", 41.05, -73.54), ("Waterbury", 41.56, -73.04)],
    "DC": [("Washington", 38.91, -77.04)],
    "DE": [("Wilmington", 39.74, -75.54), ("Dover", 39.16, -75.52), ("Newark", 39.68, -75.75)],
    "FL": [("Jacksonville", 30.33, -81.66), ("Miami", 25.76, -80.19), ("Tampa", 27.95, -82.46), ("Orlando", 28.54, -81.38), ("St. Petersburg", 27.77, -82.64), ("Hialeah", 25.86, -80.28), ("Tallahassee", 30.44, -84.28), ("Fort Lauderdale", 26.12, -80.14), ("Cape Coral", 26.56, -81.95), ("Pembroke Pines", 26.01, -80.34)],
    "GA": [("Atlanta", 33.75, -84.39), ("Augusta", 33.47, -82.01), ("Columbus", 32.46, -84.99), ("Macon", 32.84, -83.63), ("Savannah", 32.08, -81.09), ("Athens", 33.95, -83.37)],
    "HI": [("Honolulu", 21.31, -157.86), ("Pearl City", 21.39, -157.97), ("Hilo", 19.71, -155.09)],
    "IA": [("Des Moines", 41.59, -93.62), ("Cedar Rapids", 41.98, -91.67), ("Davenport", 41.52, -90.58), ("Sioux City", 42.5, -96.4)],
    "ID": [("Boise", 43.62, -116.21), ("Meridian", 43.61, -116.39), ("Nampa", 43.54, -116.56), ("Idaho Falls", 43.49, -112.04)],
    "IL": [("Chicago", 41.88, -87.63), ("Aurora", 41.76, -88.32), ("Naperville", 41.75, -88.15), ("Joliet", 41.52, -88.08), ("Rockford", 42.27, -89.09), ("Springfield", 39.78, -89.65), ("Peoria", 40.69, -89.59)],
    "IN": [("Indianapolis", 39.77, -86.16), ("Fort Wayne", 41.08, -85.14), ("Evansville", 37.97, -87.57), ("South Bend", 41.68, -86.25), ("Carmel", 39.98, -86.12)],
    "KS": [("Wichita", 37.69, -97.34), ("Overland Park", 38.98, -94.67), ("Kansas City", 39.11, -94.63), ("Topeka", 39.05, -95.68), ("Olathe", 38.88, -94.82)],
    "KY": [("Louisville", 38.25, -85.76), ("Lexington", 38.04, -84.5), ("Bowling Green", 36.99, -86.44), ("Owensboro", 37.77, -87.11)],
    "LA": [("New Orleans", 29.95, -90.07), ("Baton Rouge", 30.45, -91.15), ("Shreveport", 32.53, -93.75), ("Lafayette", 30.22, -92.02), ("Lake Charles", 30.21, -93.2)],
    "MA": [("Boston", 42.36, -71.06), ("Worcester", 42.26, -71.8), ("Springfield", 42.1, -72.59), ("Cambridge", 42.37, -71.11), ("Lowell", 42.63, -71.32)],
    "MD": [("Baltimore", 39.29, -76.61), ("Frederick", 39.41, -77.41), ("Rockville", 39.08, -77.15), ("Gaithersburg", 39.14, -77.2), ("Annapolis", 38.98, -76.49)],
    "ME": [("Portland", 43.66, -70.26), ("Lewiston", 44.1, -70.21), ("Bangor", 44.8, -68.78)],
    "MI": [("Detroit", 42.33, -83.05), ("Grand Rapids", 42.96, -85.67), ("Warren", 42.51, -83.01), ("Ann Arbor", 42.28, -83.74), ("Lansing", 42.73, -84.56)],
    "MN": [("Minneapolis", 44.98, -93.27), ("St. Paul", 44.95, -93.09), ("Rochester", 44.02, -92.48), ("Duluth", 46.79, -92.1)],
    "MO": [("Kansas City", 39.1, -94.58), ("St. Louis", 38.63, -90.2), ("Springfield", 37.21, -93.29), ("Columbia", 38.95, -92.33), ("Independence", 39.09, -94.42)],
    "MS": [("Jackson", 32.3, -90.18), ("Gulfport", 30.37, -89.09), ("Southaven", 34.99, -90.01), ("Hattiesburg", 31.33, -89.29)],
    "MT": [("Billings", 45.78, -108.5), ("Missoula", 46.87, -114.0), ("Great Falls", 47.5, -111.3), ("Bozeman", 45.68, -111.04)],
    "NC": [("Charlotte", 35.23, -80.84), ("Raleigh", 35.78, -78.64), ("Greensboro", 36.07, -79.79), ("Durham", 35.99, -78.9), ("Winston-Salem", 36.1, -80.24), ("Fayetteville", 35.05, -78.88), ("Cary", 35.79, -78.78)],
    "ND": [("Fargo", 46.88, -96.79), ("Bismarck", 46.81, -100.78), ("Grand Forks", 47.93, -97.03)],
    "NE": [("Omaha", 41.26, -95.94), ("Lincoln", 40.81, -96.68), ("Bellevue", 41.15, -95.93), ("Grand Island", 40.93, -98.34)],
    "NH": [("Manchester", 42.99, -71.45), ("Nashua", 42.76, -71.47), ("Concord", 43.21, -71.54)],
    "NJ": [("Newark", 40.74, -74.17), ("Jersey City", 40.72, -74.04), ("Paterson", 40.92, -74.17), ("Elizabeth", 40.66, -74.21), ("Trenton", 40.22, -74.76), ("Camden", 39.93, -75.12)],
    "NM": [("Albuquerque", 35.08, -106.65), ("Las Cruces", 32.32, -106.76), ("Santa Fe", 35.69, -105.94), ("Rio Rancho", 35.26, -106.67)],
    "NV": [("Las Vegas", 36.17, -115.14), ("Henderson", 36.04, -114.98), ("Reno", 39.53, -119.81), ("North Las Vegas", 36.2, -115.12), ("Sparks", 39.53, -119.75)],
    "NY": [("New York", 40.71, -74.01), ("Brooklyn", 40.65, -73.95), ("Queens", 40.73, -73.79), ("Buffalo", 42.89, -78.88), ("Rochester", 43.16, -77.61), ("Yonkers", 40.93, -73.9), ("Syracuse", 43.05, -76.15), ("Albany", 42.65, -73.76), ("White Plains", 41.03, -73.76), ("Utica", 43.10, -75.23), ("Binghamton", 42.10, -75.91), ("Ithaca", 42.44, -76.50), ("Poughkeepsie", 41.70, -73.92), ("New Rochelle", 40.91, -73.78), ("Mount Vernon", 40.91, -73.84)],
    "OH": [("Columbus", 39.96, -82.99), ("Cleveland", 41.5, -81.69), ("Cincinnati", 39.1, -84.51), ("Toledo", 41.65, -83.54), ("Akron", 41.08, -81.52), ("Dayton", 39.76, -84.19)],
    "OK": [("Oklahoma City", 35.47, -97.52), ("Tulsa", 36.15, -95.99), ("Norman", 35.22, -97.44), ("Broken Arrow", 36.05, -95.79)],
    "OR": [("Portland", 45.52, -122.68), ("Salem", 44.94, -123.04), ("Eugene", 44.05, -123.09), ("Gresham", 45.5, -122.43), ("Bend", 44.06, -121.32)],
    "PA": [("Philadelphia", 39.95, -75.17), ("Pittsburgh", 40.44, -80.0), ("Allentown", 40.61, -75.48), ("Reading", 40.34, -75.93), ("Erie", 42.13, -80.09), ("Harrisburg", 40.27, -76.88), ("Scranton", 41.41, -75.66)],
    "RI": [("Providence", 41.82, -71.41), ("Warwick", 41.7, -71.42), ("Cranston", 41.78, -71.44)],
    "SC": [("Charleston", 32.78, -79.93), ("Columbia", 34.0, -81.03), ("North Charleston", 32.85, -80.0), ("Mount Pleasant", 32.83, -79.83), ("Greenville", 34.85, -82.4)],
    "SD": [("Sioux Falls", 43.55, -96.73), ("Rapid City", 44.08, -103.23), ("Aberdeen", 45.46, -98.49)],
    "TN": [("Nashville", 36.16, -86.78), ("Memphis", 35.15, -90.05), ("Knoxville", 35.96, -83.92), ("Chattanooga", 35.05, -85.31), ("Clarksville", 36.53, -87.36), ("Murfreesboro", 35.85, -86.39)],
    "TX": [("Houston", 29.76, -95.37), ("San Antonio", 29.42, -98.49), ("Dallas", 32.78, -96.8), ("Austin", 30.27, -97.74), ("Fort Worth", 32.76, -97.33), ("El Paso", 31.76, -106.49), ("Arlington", 32.74, -97.11), ("Corpus Christi", 27.8, -97.4), ("Plano", 33.02, -96.7), ("Lubbock", 33.58, -101.86), ("Laredo", 27.53, -99.49), ("Irving", 32.81, -96.95)],
    "UT": [("Salt Lake City", 40.76, -111.89), ("West Valley City", 40.69, -112.0), ("Provo", 40.23, -111.66), ("West Jordan", 40.61, -111.94), ("Orem", 40.3, -111.69), ("St. George", 37.1, -113.58)],
    "VA": [("Virginia Beach", 36.85, -75.98), ("Norfolk", 36.85, -76.29), ("Chesapeake", 36.77, -76.29), ("Richmond", 37.54, -77.44), ("Newport News", 37.09, -76.49), ("Alexandria", 38.8, -77.05), ("Roanoke", 37.27, -79.94)],
    "VT": [("Burlington", 44.48, -73.21), ("South Burlington", 44.47, -73.17), ("Rutland", 43.61, -72.97)],
    "WA": [("Seattle", 47.61, -122.33), ("Spokane", 47.66, -117.43), ("Tacoma", 47.25, -122.44), ("Vancouver", 45.64, -122.67), ("Bellevue", 47.61, -122.2), ("Kent", 47.38, -122.23), ("Everett", 47.98, -122.2)],
    "WI": [("Milwaukee", 43.04, -87.91), ("Madison", 43.07, -89.4), ("Green Bay", 44.52, -88.02), ("Kenosha", 42.58, -87.82), ("Racine", 42.73, -87.78)],
    "WV": [("Charleston", 38.35, -81.63), ("Huntington", 38.42, -82.44), ("Morgantown", 39.63, -79.96), ("Parkersburg", 39.27, -81.56)],
    "WY": [("Cheyenne", 41.14, -104.82), ("Casper", 42.87, -106.31), ("Laramie", 41.31, -105.6)],
}

STATE_NAMES: dict[str, str] = {
    "AK": "Alaska",
    "AL": "Alabama",
    "AR": "Arkansas",
    "AZ": "Arizona",
    "CA": "California",
    "CO": "Colorado",
    "CT": "Connecticut",
    "DC": "District of Columbia",
    "DE": "Delaware",
    "FL": "Florida",
    "GA": "Georgia",
    "HI": "Hawaii",
    "IA": "Iowa",
    "ID": "Idaho",
    "IL": "Illinois",
    "IN": "Indiana",
    "KS": "Kansas",
    "KY": "Kentucky",
    "LA": "Louisiana",
    "MA": "Massachusetts",
    "MD": "Maryland",
    "ME": "Maine",
    "MI": "Michigan",
    "MN": "Minnesota",
    "MO": "Missouri",
    "MS": "Mississippi",
    "MT": "Montana",
    "NC": "North Carolina",
    "ND": "North Dakota",
    "NE": "Nebraska",
    "NH": "New Hampshire",
    "NJ": "New Jersey",
    "NM": "New Mexico",
    "NV": "Nevada",
    "NY": "New York",
    "OH": "Ohio",
    "OK": "Oklahoma",
    "OR": "Oregon",
    "PA": "Pennsylvania",
    "RI": "Rhode Island",
    "SC": "South Carolina",
    "SD": "South Dakota",
    "TN": "Tennessee",
    "TX": "Texas",
    "UT": "Utah",
    "VA": "Virginia",
    "VT": "Vermont",
    "WA": "Washington",
    "WI": "Wisconsin",
    "WV": "West Virginia",
    "WY": "Wyoming",
}

def normalize_state_code(state: str | None) -> str | None:
    if not state:
        return None
    s = state.strip().upper()
    if len(s) == 2:
        return s
    for code, name in STATE_NAMES.items():
        if name.lower() == s.lower():
            return code
    return None

def cities_for_state(state: str, max_cities: int = 12) -> list[tuple[str, float, float]]:
    code = normalize_state_code(state)
    if not code or code not in STATE_CITY_GRID:
        return []
    grid = STATE_CITY_GRID[code]
    if max_cities <= 0 or max_cities >= len(grid):
        return list(grid)
    return grid[:max_cities]
