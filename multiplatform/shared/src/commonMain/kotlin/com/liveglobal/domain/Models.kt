package com.liveglobal.domain

import kotlinx.serialization.Serializable

@Serializable
enum class UserRole { VIEWER, CREATOR, MODERATOR, ADMIN }

@Serializable
enum class StreamVisibility { PUBLIC, PRIVATE }

@Serializable
enum class StreamStatus { LIVE, ENDED, SUSPENDED }

@Serializable
data class UserProfile(
    val uid: String,
    val username: String,
    val displayName: String,
    val bio: String,
    val avatarUrl: String,
    val country: String,
    val language: String,
    val role: UserRole = UserRole.CREATOR,
    val isVerified: Boolean = false,
    val followersCount: Int = 0,
    val followingCount: Int = 0
)

@Serializable
data class LiveRoom(
    val id: String,
    val hostId: String,
    val hostName: String,
    val title: String,
    val category: String,
    val country: String,
    val language: String,
    val visibility: StreamVisibility = StreamVisibility.PUBLIC,
    val status: StreamStatus = StreamStatus.LIVE,
    val viewerCount: Int = 0,
    val allowGuests: Boolean = true,
    val qualityPreset: String = "auto"
)

object VirtualEconomyRules {
    const val CREATOR_SHARE = 0.70
    const val COIN_VALUE_CENTS = 1

    fun calculateCreatorPayoutCents(coinCost: Int): Int {
        if (coinCost <= 0) return 0
        return (coinCost * COIN_VALUE_CENTS * CREATOR_SHARE).toInt()
    }
}
