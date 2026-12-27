package com.liveglobal.api

import com.liveglobal.domain.LiveRoom
import com.liveglobal.domain.StreamStatus
import com.liveglobal.domain.StreamVisibility
import org.springframework.http.ResponseEntity
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.*
import java.util.UUID

data class CreateRoomRequest(
    val title: String,
    val category: String,
    val country: String,
    val language: String,
    val visibility: StreamVisibility = StreamVisibility.PUBLIC,
    val allowGuests: Boolean = true
)

@RestController
@RequestMapping("/api/v1/rooms")
class LiveRoomController {

    @GetMapping("/public")
    fun listPublicLiveRooms(
        @RequestParam(required = false) category: String?,
        @RequestParam(required = false) country: String?,
        @RequestParam(required = false) language: String?
    ): ResponseEntity<List<LiveRoom>> {
        // Delegates to PostgreSQL/Redis repository in full Spring Boot deployment
        return ResponseEntity.ok(emptyList())
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('CREATOR', 'ADMIN')")
    fun createRoom(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody request: CreateRoomRequest
    ): ResponseEntity<LiveRoom> {
        val room = LiveRoom(
            id = UUID.randomUUID().toString(),
            hostId = jwt.subject,
            hostName = jwt.getClaimAsString("name") ?: "Creator",
            title = request.title.take(120),
            category = request.category,
            country = request.country.take(4),
            language = request.language.take(5),
            visibility = request.visibility,
            status = StreamStatus.LIVE,
            allowGuests = request.allowGuests
        )
        return ResponseEntity.ok(room)
    }

    @PostMapping("/{roomId}/moderate/suspend")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    fun suspendRoom(@PathVariable roomId: String): ResponseEntity<Map<String, String>> {
        return ResponseEntity.ok(mapOf("roomId" to roomId, "status" to "SUSPENDED"))
    }
}
