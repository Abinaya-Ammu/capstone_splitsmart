package com.splitsmart.splitsmart_backend.controller;

import com.splitsmart.splitsmart_backend.entity.ChatMessage;
import com.splitsmart.splitsmart_backend.entity.Group;
import com.splitsmart.splitsmart_backend.entity.User;
import com.splitsmart.splitsmart_backend.exception.ResourceNotFoundException;
import com.splitsmart.splitsmart_backend.repository.ChatMessageRepository;
import com.splitsmart.splitsmart_backend.repository.GroupMemberRepository;
import com.splitsmart.splitsmart_backend.repository.GroupRepository;
import com.splitsmart.splitsmart_backend.repository.UserRepository;
import com.splitsmart.splitsmart_backend.util.ApiResponse;
import com.splitsmart.splitsmart_backend.util.SecurityUtil;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
@Tag(name="Chat")
@SecurityRequirement(name="bearerAuth")
public class ChatController {

    private final ChatMessageRepository chatRepo;
    private final GroupRepository groupRepo;
    private final GroupMemberRepository memberRepo;
    private final UserRepository userRepo;

    @GetMapping("/group/{groupId}")
    public ResponseEntity<ApiResponse<List<Map<String,Object>>>> getMessages(@PathVariable Long groupId) {
        Long uid = SecurityUtil.getCurrentUserId();
        // verify member
        if (!memberRepo.existsByGroupIdAndUserIdAndIsActiveTrue(groupId, uid))
            return ResponseEntity.status(403).body(ApiResponse.error("Not a group member"));

        List<Map<String,Object>> msgs = chatRepo.findByGroupIdOrderByCreatedAtAsc(groupId)
            .stream().map(m -> Map.<String,Object>of(
                "id",       m.getId(),
                "message",  m.getMessage(),
                "type",     m.getType().name(),
                "expenseId",m.getExpenseId() != null ? m.getExpenseId() : "",
                "senderId", m.getSender().getId(),
                "senderName",m.getSender().getName(),
                "createdAt",m.getCreatedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
            )).collect(Collectors.toList());

        return ResponseEntity.ok(ApiResponse.success("OK", msgs));
    }

    @PostMapping("/group/{groupId}")
    public ResponseEntity<ApiResponse<Map<String,Object>>> sendMessage(
            @PathVariable Long groupId, @RequestBody SendRequest req) {
        Long uid = SecurityUtil.getCurrentUserId();
        if (!memberRepo.existsByGroupIdAndUserIdAndIsActiveTrue(groupId, uid))
            return ResponseEntity.status(403).body(ApiResponse.error("Not a group member"));
        if (req.getMessage() == null || req.getMessage().isBlank())
            return ResponseEntity.badRequest().body(ApiResponse.error("Message cannot be empty"));

        Group group = groupRepo.findById(groupId).orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        User sender = userRepo.findById(uid).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        ChatMessage msg = chatRepo.save(ChatMessage.builder()
            .group(group).sender(sender)
            .message(req.getMessage().trim())
            .type(ChatMessage.MessageType.TEXT)
            .build());

        return ResponseEntity.ok(ApiResponse.success("Sent", Map.of(
            "id", msg.getId(),
            "message", msg.getMessage(),
            "senderId", sender.getId(),
            "senderName", sender.getName(),
            "createdAt", msg.getCreatedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
        )));
    }

    @Data static class SendRequest { private String message; }
}
