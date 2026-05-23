import random

_LEAD_POOL = [
    {
        "name": "John Doe",
        "email": "john.doe@example.com",
        "source": "open_house",
        "message": "Loved the property at 5678 Pine. Can we schedule a second walk-through?",
        "property_address": "5678 Pine St",
    },
    {
        "name": "Maria Chen",
        "email": "maria.c@example.com",
        "source": "zillow",
        "message": "Is the listing on 123 Maple still available? What's the HOA?",
        "property_address": "123 Maple St",
    },
    {
        "name": "Devon Wright",
        "email": "devon.w@example.com",
        "source": "referral",
        "message": "Looking for a 3BR in Eastside under $850k. Any leads?",
        "property_address": None,
    },
    {
        "name": "Priya Singh",
        "email": "priya.s@example.com",
        "source": "open_house",
        "message": "We toured Pine on Sunday — what's the timeline for offers?",
        "property_address": "5678 Pine St",
    },
]


_LISTINGS = [
    {
        "address": "123 Maple St",
        "price": 825000,
        "beds": 3,
        "baths": 2,
        "sqft": 1840,
        "highlights": "Renovated kitchen, oversized lot, walk to schools",
    },
    {
        "address": "5678 Pine St",
        "price": 1150000,
        "beds": 4,
        "baths": 3,
        "sqft": 2400,
        "highlights": "Mid-century original, hardwoods, pool, view lot",
    },
    {
        "address": "90 Oak Ave",
        "price": 675000,
        "beds": 2,
        "baths": 2,
        "sqft": 1320,
        "highlights": "Updated condo, downtown, garage parking",
    },
]


_DISCLOSURES = [
    {
        "address": "5678 Pine St",
        "text": (
            "Roof: replaced 2019, 25-yr warranty transferable.\n"
            "Plumbing: original copper supply lines, no leaks reported in 5 yrs.\n"
            "Foundation: hairline crack noted on south wall, monitored — no movement.\n"
            "HOA: monthly $185, special assessment of $2,400 for siding (2025).\n"
            "Permits: 2022 rear deck addition unpermitted; seller offering $5k credit.\n"
            "Environmental: prior owner noted seasonal drainage in NE corner of yard."
        ),
    },
    {
        "address": "123 Maple St",
        "text": (
            "Roof: composition shingle, age 11 years, no current leaks.\n"
            "Sewer: lateral inspection 2024 — root intrusion at 18ft, recommended scope.\n"
            "Electrical: panel upgraded 2021, 200A service.\n"
            "Disclosed work: bathroom remodel 2020, contractor unlicensed.\n"
            "Neighborhood: noted occasional rail noise from line 0.4mi east."
        ),
    },
]


def fetch_new_leads(limit: int = 1):
    return random.sample(_LEAD_POOL, min(limit, len(_LEAD_POOL)))


def fetch_active_listings(limit: int = 1):
    return random.sample(_LISTINGS, min(limit, len(_LISTINGS)))


def fetch_disclosure():
    return random.choice(_DISCLOSURES)
