type Schema = Record<string, unknown>;

const str = { type: "string" };
const int = { type: "integer" };
const number = { type: "number" };
const bool = { type: "boolean" };
const uuid = { type: "string", format: "uuid" };
const dateTime = { type: "string", format: "date-time" };
const date = { type: "string", format: "date" };
const email = { type: "string", format: "email" };
const password = { type: "string", format: "password" };
const newPassword = { ...password, minLength: 15 };
const token = { type: "string", pattern: "^[a-f0-9]{64}$" };
const cabin = { type: "string", enum: ["ECONOMY", "BUSINESS"] };
const airportCode = { type: "string", example: "IST" };

const ref = (name: string): Schema => ({
  $ref: `#/components/schemas/${name}`
});

const arr = (items: Schema): Schema => ({
  type: "array", items
});

const obj = (
  properties: Record<string, Schema>,
  required: string[] = []
): Schema => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {})
});

const message = obj({ success: bool, message: str });
const result = (data: Schema) => obj({ success: bool, data });
const list = (data: Schema) => obj({
  success: bool,
  count: int,
  data: arr(data)
});

const body = (fields: Record<string, Schema>) =>
  obj(fields, Object.keys(fields));

const q = (name: string, schema: Schema, required = false) => ({
  name, in: "query", required, schema
});

const pathParam = (name: string, schema: Schema = uuid) => ({
  name, in: "path", required: true, schema
});

function operation(
  tag: string,
  summary: string,
  options: {
    auth?: boolean;
    body?: Schema;
    params?: unknown[];
    response?: Schema;
    code?: number;
    errors?: number[];
  } = {}
) {
  return {
    tags: [tag],
    summary,

    ...(options.auth ? {
      security: [{ bearerAuth: [] }]
    } : {}),

    ...(options.body ? {
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: options.body
          }
        }
      }
    } : {}),

    ...(options.params ? {
      parameters: options.params
    } : {}),

    responses: {
      [options.code || 200]: {
        description: "Successful operation",
        content: {
          "application/json": {
            schema: options.response || message
          }
        }
      },

      ...Object.fromEntries(
        (options.errors || [400, 500]).map(code => [
          code,
          {
            description: "Request failed",
            content: {
              "application/json": { schema: message }
            }
          }
        ])
      )
    }
  };
}

const authErrors = [400, 401, 403, 404, 409, 429, 500];

const searchParams = [
  q("from", airportCode, true),
  q("to", { ...airportCode, example: "LHR" }, true),
  q("passengers", { ...int, minimum: 1, maximum: 9, default: 1 }),
  q("cabin", { ...cabin, default: "ECONOMY" }),
  q("sort", { type: "string", enum: ["price", "departure"] })
];

const passengerInput = body({
  firstName: str,
  lastName: str,
  seatNumber: { ...str, example: "12A" }
});

const roundTripPassenger = body({
  firstName: str,
  lastName: str,
  outboundSeatNumber: { ...str, example: "12A" },
  returnSeatNumber: { ...str, example: "13A" }
});

const bookingKeyHeader = {
  name: "Idempotency-Key",
  in: "header",
  required: true,
  description: "Client-generated UUID scoped to the authenticated user across both booking endpoints. Keep it for retries of the same booking request.",
  schema: uuid
};

const priceConflict = body({
  success: { ...bool, enum: [false] },
  message: str,
  code: { ...str, enum: ["PRICE_CHANGED"] },
  currentPrices: obj({
    outbound: ref("AcceptedBookingPrice"),
    return: ref("AcceptedBookingPrice")
  }, ["outbound"])
});

function bookingOperation(
  summary: string,
  request: Schema,
  booking: Schema,
  emailResults: Record<string, Schema>
) {
  const envelope = { success: bool, message: str, data: booking };
  const created = operation("Reservations", summary, {
    auth: true,
    params: [bookingKeyHeader],
    code: 201,
    body: request,
    response: body({
      ...envelope,
      replayed: { ...bool, enum: [false] },
      emailSent: bool,
      ...emailResults
    }),
    errors: authErrors
  });

  return {
    ...created,
    description: "Submit the price approved for every leg, in minor units for all passengers. Repeat an identical request with the same key to retrieve an existing booking. If prices change, review the updated quote and submit a new attempt only after the traveler approves it.",
    responses: {
      ...created.responses,
      200: {
        description: "Existing booking retrieved. No confirmation emails are sent on replay.",
        content: { "application/json": { schema: body({
          ...envelope,
          replayed: { ...bool, enum: [true] }
        }) } }
      },
      409: {
        description: "Price changed, seats are unavailable, or the key already belongs to a different booking request. The price response includes the return leg for a round-trip request.",
        content: { "application/json": { schema: { oneOf: [
          priceConflict,
          body({
            success: { ...bool, enum: [false] },
            message: str,
            code: { ...str, enum: ["SEAT_UNAVAILABLE", "IDEMPOTENCY_CONFLICT"] }
          })
        ] } } }
      }
    }
  };
}

export const openApiDocument = {
  openapi: "3.0.3",

  info: {
    title: "SkyReserve API",
    version: "1.0.0",
    description: "Demo flight reservation system. All prices are simulated. Monetary fields ending in Minor are integer minor units; TRY amounts are stored in kurus. Timestamps use ISO 8601."
  },

  servers: [{ url: "/" }],

  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT"
      }
    },

    schemas: {
      AcceptedBookingPrice: body({
        amountMinor: {
          ...int, minimum: 0, maximum: 2_147_483_647,
          description: "Total price for all passengers on this leg, in the currency's minor units."
        },
        currency: { ...str, pattern: "^[A-Z]{3}$", example: "TRY" }
      }),
      User: obj({
        id: uuid,
        firstName: str,
        lastName: str,
        email,
        role: { type: "string", enum: ["USER", "ADMIN"] },
        emailVerifiedAt: { ...dateTime, nullable: true },
        disabledAt: { ...dateTime, nullable: true },
        lastLoginAt: { ...dateTime, nullable: true },
        createdAt: dateTime
      }),

      Airport: obj({
        id: uuid,
        iataCode: str,
        name: str,
        city: str,
        country: str,
        timezone: str
      }),

      Airline: obj({
        id: uuid,
        iataCode: str,
        name: str,
        country: str
      }),

      Aircraft: obj({
        id: uuid,
        code: str,
        manufacturer: str,
        model: str,
        economySeats: int,
        businessSeats: int
      }),

      Flight: obj({
        id: uuid,
        flightNumber: str,
        airlineId: uuid,
        aircraftId: uuid,
        departureAirportId: uuid,
        arrivalAirportId: uuid,
        departureDate: dateTime,
        departureAt: dateTime,
        arrivalAt: dateTime,
        economyPriceMinor: int,
        businessPriceMinor: int,
        availableEconomy: int,
        availableBusiness: int,
        currency: str,
        status: {
          type: "string",
          enum: ["SCHEDULED", "CANCELLED", "DEPARTED", "ARRIVED"]
        },
        airline: ref("Airline"),
        aircraft: ref("Aircraft"),
        departureAirport: ref("Airport"),
        arrivalAirport: ref("Airport")
      }),

      FlightSearchResult: {
        allOf: [
          ref("Flight"),
          obj({
            selectedCabin: cabin,
            passengers: int,
            pricePerPassenger: number,
            totalPrice: number,
            availableSeats: int,
            durationMinutes: int
          })
        ]
      },

      Seat: obj({
        id: uuid,
        flightId: uuid,
        seatNumber: str,
        rowNumber: int,
        seatLetter: str,
        cabin,
        status: {
          type: "string",
          enum: ["AVAILABLE", "BOOKED"]
        }
      }),

      CabinSeats: obj({
        priceMinor: int,
        totalSeats: int,
        availableSeats: int,
        seats: arr(ref("Seat"))
      }),

      SeatMap: obj({
        flightId: uuid,
        flightNumber: str,
        aircraft: str,
        totalSeats: int,
        economy: ref("CabinSeats"),
        business: ref("CabinSeats")
      }),

      Ticket: obj({
        id: uuid,
        ticketNumber: str,
        passengerId: uuid,
        createdAt: dateTime
      }),

      Passenger: obj({
        id: uuid,
        firstName: str,
        lastName: str,
        priceMinor: int,
        seat: ref("Seat"),
        ticket: {
          type: "object",
          nullable: true,
          allOf: [ref("Ticket")]
        }
      }),

      Reservation: obj({
        id: uuid,
        pnr: str,
        userId: uuid,
        flightId: uuid,
        roundTripId: { ...uuid, nullable: true },
        tripLeg: { type: "string", nullable: true },
        cabin,
        passengerCount: int,
        totalPriceMinor: int,
        currency: str,
        status: {
          type: "string",
          enum: ["CONFIRMED", "CANCELLED"]
        },
        createdAt: dateTime,
        cancelledAt: { ...dateTime, nullable: true },
        passengers: arr(ref("Passenger")),
        flight: ref("Flight")
      }),

      RoundTripOption: obj({
        outbound: ref("FlightSearchResult"),
        returnFlight: ref("FlightSearchResult"),
        passengers: int,
        cabin,
        currency: str,
        totalPriceMinor: int,
        totalPrice: number
      }),

      RoundTripBooking: obj({
        roundTripId: uuid,
        outbound: ref("Reservation"),
        returnFlight: ref("Reservation"),
        currency: str,
        totalPriceMinor: int
      }),

      LoginResponse: obj({
        success: bool,
        message: str,
        accessToken: str,
        refreshToken: token,
        user: ref("User")
      }),

      Dashboard: obj({
        users: int,
        flights: int,
        airports: int,
        airlines: int,
        reservations: int,
        confirmed: int,
        cancelled: int,
        bookedSeats: int,
        totalSeats: int,
        availableSeats: int,
        tickets: int,
        roundTrips: int,
        occupancyRate: number,
        demoBookingValues: arr(obj({
          currency: str,
          _sum: obj({ totalPriceMinor: int })
        }))
      })
    }
  },

  paths: {
    "/api/health": {
      get: operation("System", "Health check", {
        response: obj({
          status: str,
          database: str,
          registeredUsers: int
        })
      })
    },

    "/api/auth/register": {
      post: operation("Authentication", "Register user", {
        body: body({
          firstName: str,
          lastName: str,
          email,
          password: newPassword
        }),
        code: 201,
        errors: [400, 409, 429, 500],
        response: obj({
          success: bool,
          message: str,
          verificationEmailSent: bool,
          user: ref("User")
        })
      })
    },

    "/api/auth/login": {
      post: operation("Authentication", "Login", {
        body: body({ email, password }),
        response: ref("LoginResponse"),
        errors: [400, 401, 429, 500]
      })
    },

    "/api/auth/me": {
      get: operation("Authentication", "Current user profile", {
        auth: true,
        errors: authErrors,
        response: obj({ success: bool, user: ref("User") })
      })
    },

    "/api/auth/refresh": {
      post: operation("Authentication", "Refresh access token", {
        body: body({ refreshToken: token }),
        response: obj({
          success: bool,
          message: str,
          accessToken: str,
          refreshToken: token
        }),
        errors: [400, 401, 429, 500]
      })
    },

    "/api/auth/logout": {
      post: operation("Authentication", "Logout", {
        auth: true, errors: authErrors
      })
    },

    "/api/auth/forgot-password": {
      post: operation("Authentication", "Request password reset", {
        body: body({ email }),
        errors: [400, 429, 500]
      })
    },

    "/api/auth/reset-password": {
      post: operation("Authentication", "Reset password", {
        body: body({ token, newPassword }),
        errors: [400, 429, 500]
      })
    },

    "/api/auth/verify-email": {
      post: operation("Authentication", "Verify email", {
        body: body({ token }),
        errors: [400, 429, 500]
      })
    },

    "/api/auth/resend-verification": {
      post: operation("Authentication", "Resend verification email", {
        auth: true, errors: authErrors
      })
    },

    "/api/auth/change-password": {
      post: operation("Authentication", "Change password", {
        auth: true,
        body: body({ currentPassword: password, newPassword }),
        errors: authErrors
      })
    },

    "/api/airports": {
      get: operation("Catalog", "List airports", {
        response: list(ref("Airport"))
      })
    },

    "/api/airlines": {
      get: operation("Catalog", "List airlines", {
        response: list(ref("Airline"))
      })
    },

    "/api/aircraft": {
      get: operation("Catalog", "List aircraft", {
        response: list(ref("Aircraft"))
      })
    },

    "/api/flights/search": {
      get: operation("Flights", "Search one-way flights", {
        params: [
          ...searchParams,
          q("date", date, true),
          q("maxPriceMinor", int)
        ],
        response: list(ref("FlightSearchResult"))
      })
    },

    "/api/flights/round-trip": {
      get: operation("Flights", "Search round-trip flights", {
        params: [
          ...searchParams,
          q("departureDate", date, true),
          q("returnDate", date, true)
        ],
        response: list(ref("RoundTripOption"))
      })
    },

    "/api/flights/{flightId}/seats": {
      get: operation("Flights", "Get flight seat map", {
        params: [pathParam("flightId")],
        response: result(ref("SeatMap")),
        errors: [400, 404, 500]
      })
    },

    "/api/reservations": {
      post: bookingOperation(
        "Create one-way reservation",
        body({
          flightId: uuid,
          cabin,
          acceptedPrice: ref("AcceptedBookingPrice"),
          passengers: arr(passengerInput)
        }),
        ref("Reservation"),
        {}
      ),
      get: operation("Reservations", "My reservations", {
        auth: true,
        response: list(ref("Reservation")),
        errors: authErrors
      })
    },

    "/api/reservations/idempotency": {
      get: operation("Reservations", "Retrieve the authenticated user's completed booking attempt", {
        auth: true,
        params: [bookingKeyHeader],
        response: result({
          oneOf: [
            body({ pnr: str }),
            body({ roundTripId: uuid })
          ]
        }),
        errors: [400, 401, 404, 500]
      })
    },

    "/api/reservations/{pnr}": {
      get: operation("Reservations", "Reservation details", {
        auth: true,
        params: [pathParam("pnr", str)],
        response: result(ref("Reservation")),
        errors: authErrors
      })
    },

    "/api/reservations/{pnr}/cancel": {
      post: operation("Reservations", "Cancel reservation", {
        auth: true,
        params: [pathParam("pnr", str)],
        response: obj({
          success: bool,
          message: str,
          emailSent: bool,
          data: obj({
            pnr: str,
            status: str,
            cancelledAt: dateTime,
            releasedSeats: int,
            totalPriceMinor: int,
            currency: str
          })
        }),
        errors: authErrors
      })
    },

    "/api/reservations/round-trip": {
      post: bookingOperation(
        "Create round-trip reservation",
        body({
          outboundFlightId: uuid,
          returnFlightId: uuid,
          cabin,
          acceptedPrices: body({
            outbound: ref("AcceptedBookingPrice"),
            return: ref("AcceptedBookingPrice")
          }),
          passengers: arr(roundTripPassenger)
        }),
        ref("RoundTripBooking"),
        { emailsSent: body({ outbound: bool, return: bool }) }
      )
    },

    "/api/reservations/round-trip/{tripId}": {
      get: operation("Reservations", "Round-trip details", {
        auth: true,
        params: [pathParam("tripId")],
        response: result(obj({
          id: uuid,
          userId: uuid,
          createdAt: dateTime,
          reservations: arr(ref("Reservation"))
        })),
        errors: authErrors
      })
    },

    "/api/admin/dashboard": {
      get: operation("Admin", "Dashboard statistics", {
        auth: true,
        response: result(ref("Dashboard")),
        errors: authErrors
      })
    },

    "/api/admin/users": {
      get: operation("Admin", "List users", {
        auth: true,
        response: list(ref("User")),
        errors: authErrors
      })
    },

    "/api/admin/users/{userId}/status": {
      patch: operation("Admin", "Disable or enable user", {
        auth: true,
        params: [pathParam("userId")],
        body: body({ disabled: bool }),
        response: obj({
          success: bool,
          message: str,
          data: obj({
            user: ref("User"),
            revokedSessions: int
          })
        }),
        errors: authErrors
      })
    },

    "/api/admin/flights": {
      get: operation("Admin", "List flights", {
        auth: true,
        response: list(ref("Flight")),
        errors: authErrors
      }),
      post: operation("Admin", "Create flight and seats", {
        auth: true,
        code: 201,
        body: body({
          flightNumber: { ...str, example: "TK9901" },
          airlineCode: { ...str, example: "TK" },
          aircraftCode: { ...str, example: "A320" },
          from: airportCode,
          to: { ...str, example: "MAD" },
          departureAt: dateTime,
          arrivalAt: dateTime,
          economyPriceMinor: int,
          businessPriceMinor: int
        }),
        response: obj({
          success: bool,
          message: str,
          data: {
            allOf: [
              ref("Flight"),
              obj({ createdSeats: int })
            ]
          }
        }),
        errors: authErrors
      })
    },

    "/api/admin/flights/{flightId}/prices": {
      patch: operation("Admin", "Update flight prices", {
        auth: true,
        params: [pathParam("flightId")],
        body: obj({
          economyPriceMinor: int,
          businessPriceMinor: int
        }),
        response: obj({
          success: bool,
          message: str,
          data: ref("Flight")
        }),
        errors: authErrors
      })
    },

    "/api/admin/flights/{flightId}/cancel": {
      post: operation("Admin", "Cancel unbooked flight", {
        auth: true,
        params: [pathParam("flightId")],
        errors: authErrors
      })
    },

    "/api/admin/reservations": {
      get: operation("Admin", "List all reservations", {
        auth: true,
        response: list(ref("Reservation")),
        errors: authErrors
      })
    }
  }
};
