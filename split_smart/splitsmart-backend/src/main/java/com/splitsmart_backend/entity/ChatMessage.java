package com.splitsmart.splitsmart_backend.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name="chat_messages")
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ChatMessage {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY)
    @JoinColumn(name="group_id",nullable=false)
    private Group group;

    @ManyToOne(fetch=FetchType.LAZY)
    @JoinColumn(name="user_id",nullable=false)
    private User sender;

    @Column(nullable=false,length=1000)
    private String message;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private MessageType type = MessageType.TEXT;

    // optional: link to expense
    private Long expenseId;

    @Builder.Default
    @Column(updatable=false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public enum MessageType { TEXT, EXPENSE_REF, SYSTEM }
}
